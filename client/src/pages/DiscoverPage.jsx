import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrganization } from '../context/OrganizationContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as organizationApi from '../services/organizationApi';
import * as adminJoinRequestApi from '../services/adminJoinRequestApi';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Badge from '../components/ui/Badge';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';

export default function DiscoverPage() {
  const navigate = useNavigate();
  const { loadOrganizations, selectOrganization } = useOrganization();
  const searchAction = useAsyncAction();
  const joinAction = useAsyncAction();
  const requestAction = useAsyncAction();
  const cancelAction = useAsyncAction();
  const [query, setQuery] = useState('');
  const [organizations, setOrganizations] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [active, setActive] = useState(null);
  const [mode, setMode] = useState('join');
  const [joinCode, setJoinCode] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const result = await adminJoinRequestApi.listMine({ page: 1, limit: 50 });
      setMyRequests(result.items);
    } catch {
      // The request action displays errors.
    }
  }, []);

  const load = useCallback(
    async (q = '') => {
      try {
        const result = await searchAction.run(() =>
          organizationApi.discover({ q: q || undefined, page: 1, limit: 50 }),
        );
        setOrganizations(result.items);
      } catch {
        // Error is displayed by the search action state.
      }
    },
    // searchAction.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    load();
    loadRequests();
  }, [load, loadRequests]);

  function open(organization, nextMode) {
    setActive(organization);
    setMode(nextMode);
    setJoinCode('');
    setReason('');
    joinAction.reset();
    requestAction.reset();
  }

  async function handleJoin(event) {
    event.preventDefault();
    try {
      const result = await joinAction.run(() =>
        organizationApi.join(active.id, { joinCode: joinCode.trim() || undefined }),
      );
      await loadOrganizations();
      await selectOrganization(result.organization?.id ?? active.id);
      navigate(`/organizations/${result.organization?.id ?? active.id}`);
    } catch {
      // Error is displayed by the join action state.
    }
  }

  async function handleRequest(event) {
    event.preventDefault();
    setMessage('');
    try {
      await requestAction.run(() =>
        adminJoinRequestApi.create(active.id, { reason: reason.trim() }),
      );
      setMessage(`Admin access request sent to ${active.name}.`);
      setActive(null);
      await loadRequests();
    } catch {
      // Error is displayed by the request action state.
    }
  }

  async function handleCancel(requestId) {
    setMessage('');
    try {
      await cancelAction.run(() => adminJoinRequestApi.cancel(requestId));
      setMessage('Admin access request cancelled.');
      await loadRequests();
    } catch {
      // Error is displayed by the cancel action state.
    }
  }

  return (
    <div>
      <PageHeader
        title="Discover organizations"
        description="Find a public organization, join with a code, or request Admin access."
      />

      <ErrorBanner error={searchAction.error} onRetry={() => load(query)} />
      <StatusBanner>{message}</StatusBanner>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          load(query);
        }}
        className="mb-6 flex flex-wrap items-end gap-2 rounded-panel border border-line bg-surface p-4 shadow-subtle"
      >
        <Input
          label="Search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, city or state"
          className="flex-1 min-w-[220px]"
        />
        <Button type="submit" variant="secondary" disabled={searchAction.state === 'loading'}>
          {searchAction.state === 'loading' ? 'Searching…' : 'Search'}
        </Button>
      </form>

      {searchAction.state === 'loading' && <Spinner label="Finding organizations…" />}

      {searchAction.state === 'ready' && organizations.length === 0 && (
        <EmptyState
          title="No public organizations found"
          description="Try a different search, or ask an Owner for an invitation."
        />
      )}

      {organizations.length > 0 && (
        <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-subtle">
          {organizations.map((organization) => (
            <div
              key={organization.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 transition-colors last:border-b-0 hover:bg-canvas/50"
            >
              <div className="min-w-0">
                <p className="font-medium text-ink">{organization.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {[organization.type, organization.city, organization.state]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!organization.joining?.directJoiningEnabled ? (
                  <Badge tone="neutral">Joining closed</Badge>
                ) : organization.joining?.requireJoinCode ? (
                  <Badge tone="warning">Join code required</Badge>
                ) : (
                  <Badge tone="success">Open to join</Badge>
                )}
                {organization.joining?.directJoiningEnabled && (
                  <Button variant="secondary" size="sm" onClick={() => open(organization, 'join')}>
                    Join
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => open(organization, 'admin')}>
                  Request Admin
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {myRequests.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-base font-semibold text-ink">My Admin requests</h2>
          <ErrorBanner error={cancelAction.error} />
          <div className="mt-3 overflow-hidden rounded-panel border border-line bg-surface shadow-subtle">
            {myRequests.map((request) => (
              <div
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 last:border-b-0"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {request.organization?.name || 'Organization'}
                  </p>
                  <p className="text-xs text-muted">{request.reason || 'No reason provided'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      request.status === 'APPROVED'
                        ? 'success'
                        : request.status === 'REJECTED'
                          ? 'danger'
                          : request.status === 'PENDING'
                            ? 'warning'
                            : 'neutral'
                    }
                  >
                    {request.status}
                  </Badge>
                  {request.status === 'PENDING' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={cancelAction.state === 'loading'}
                      onClick={() => handleCancel(request.id)}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {active && (
        <Modal
          title={mode === 'join' ? `Join ${active.name}` : `Request Admin access to ${active.name}`}
          onClose={() => setActive(null)}
        >
          <ErrorBanner error={joinAction.error} />
          <ErrorBanner error={requestAction.error} />
          {mode === 'join' ? (
            <form onSubmit={handleJoin} className="space-y-4">
              <p className="text-sm text-secondary">
                You will join as a REPORTER
                {active.joining?.requireJoinCode ? ' using a join code' : ''}.
              </p>
              {active.joining?.requireJoinCode && (
                <Input
                  label="Join code"
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value)}
                  required
                />
              )}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setActive(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={joinAction.state === 'loading'}>
                  {joinAction.state === 'loading' ? 'Joining…' : 'Join organization'}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRequest} className="space-y-4">
              <p className="text-sm text-secondary">
                An Owner must approve your request before you receive Admin access.
              </p>
              <Textarea
                label="Reason (optional)"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setActive(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={requestAction.state === 'loading'}>
                  {requestAction.state === 'loading' ? 'Sending…' : 'Send request'}
                </Button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

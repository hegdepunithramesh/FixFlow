import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useOrganization } from '../context/OrganizationContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as organizationApi from '../services/organizationApi';
import * as invitationApi from '../services/invitationApi';
import * as adminJoinRequestApi from '../services/adminJoinRequestApi';
import * as membershipApi from '../services/membershipApi';
import { INVITABLE_ROLES } from '../config/constants';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';
import ConfirmDialog from '../components/ui/ConfirmDialog';

function Panel({ title, description, children }) {
  return (
    <section className="rounded-panel border border-line bg-surface p-5 shadow-subtle">
      <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function OrganizationSettingsPage() {
  const { organizationId } = useParams();
  const {
    organization,
    members,
    role,
    detailState,
    error,
    selectOrganization,
    setOrganization,
    loadOrganizations,
  } = useOrganization();

  const joiningAction = useAsyncAction();
  const rotationAction = useAsyncAction();
  const invitationAction = useAsyncAction();
  const requestAction = useAsyncAction();
  const transferAction = useAsyncAction();

  const [visibility, setVisibility] = useState('PRIVATE');
  const [directJoiningEnabled, setDirectJoiningEnabled] = useState(false);
  const [requireJoinCode, setRequireJoinCode] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [invitations, setInvitations] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('REPORTER');
  const [requests, setRequests] = useState([]);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [confirm, setConfirm] = useState(null);

  const isOwner = role === 'OWNER';

  const loadSupportingData = useCallback(async () => {
    const [inviteResult, requestResult, auditResult] = await Promise.all([
      invitationApi.list(organizationId, { page: 1, limit: 50 }),
      adminJoinRequestApi.listForOrganization(organizationId, { page: 1, limit: 50 }),
      organizationApi.listAuditLogs(organizationId, { page: 1, limit: 20 }),
    ]);
    setInvitations(inviteResult.items);
    setRequests(requestResult.items);
    setAuditLogs(auditResult.items);
  }, [organizationId]);

  useEffect(() => {
    selectOrganization(organizationId);
  }, [organizationId, selectOrganization]);

  useEffect(() => {
    if (!organization || !isOwner) return;
    setVisibility(organization.visibility ?? 'PRIVATE');
    setDirectJoiningEnabled(Boolean(organization.joining?.directJoiningEnabled));
    setRequireJoinCode(Boolean(organization.joining?.requireJoinCode));
    loadSupportingData().catch(() => {
      // Actions display their own errors when used.
    });
  }, [organization, isOwner, loadSupportingData]);

  async function handleJoining(event) {
    event.preventDefault();
    setStatusMessage('');
    try {
      const result = await joiningAction.run(() =>
        organizationApi.updateJoiningSettings(organizationId, {
          visibility,
          directJoiningEnabled,
          requireJoinCode,
        }),
      );
      setOrganization(result.organization ?? (await organizationApi.get(organizationId)));
      if (result.joinCode) setJoinCode(result.joinCode);
      setStatusMessage('Joining settings updated.');
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleRotate() {
    setStatusMessage('');
    try {
      const result = await rotationAction.run(() => organizationApi.rotateJoinCode(organizationId));
      setJoinCode(result.joinCode ?? '');
      setOrganization(result.organization ?? (await organizationApi.get(organizationId)));
      setConfirm(null);
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleInvite(event) {
    event.preventDefault();
    setStatusMessage('');
    try {
      const result = await invitationAction.run(() =>
        invitationApi.create(organizationId, { email: inviteEmail.trim(), role: inviteRole }),
      );
      setInviteEmail('');
      if (result.token) setJoinCode(`Invitation token: ${result.token}`);
      setInvitations((current) => [result.invitation, ...current]);
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleRevoke(invitation) {
    setStatusMessage('');
    try {
      const result = await invitationAction.run(() =>
        invitationApi.revoke(organizationId, invitation.id),
      );
      setInvitations((current) =>
        current.map((item) => (item.id === invitation.id ? result.invitation : item)),
      );
      setStatusMessage(`Revoked invitation for ${invitation.invitedEmail}.`);
      setConfirm(null);
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleReview(request, decision) {
    setStatusMessage('');
    try {
      const result = await requestAction.run(() =>
        decision === 'approve'
          ? adminJoinRequestApi.approve(organizationId, request.id, {})
          : adminJoinRequestApi.reject(organizationId, request.id, {}),
      );
      const updated = result.request ?? result;
      setRequests((current) => current.map((item) => (item.id === request.id ? updated : item)));
      setStatusMessage(`Admin request ${decision === 'approve' ? 'approved' : 'rejected'}.`);
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleTransfer() {
    try {
      await transferAction.run(() => membershipApi.transferOwnership(organizationId, newOwnerId));
      setConfirm(null);
      setNewOwnerId('');
      await loadOrganizations();
      await selectOrganization(organizationId);
    } catch {
      // Error is displayed by the action state.
    }
  }

  if (detailState === 'loading') return <Spinner label="Loading organization…" />;
  if (detailState === 'error') {
    return <ErrorBanner error={error} onRetry={() => selectOrganization(organizationId)} />;
  }
  if (!organization) return null;
  if (!isOwner) {
    return (
      <div className="rounded-panel border border-line bg-surface p-6 text-sm text-secondary shadow-subtle">
        Only the organization Owner can manage settings.
        <div className="mt-4">
          <Link to={`/organizations/${organizationId}`} className="text-primary hover:underline">
            Back to organization
          </Link>
        </div>
      </div>
    );
  }

  const transferCandidates = members.filter(
    (member) => member.role !== 'OWNER' && member.status === 'ACTIVE',
  );

  return (
    <div>
      <PageHeader
        title={`Settings · ${organization.name}`}
        description="Owner controls for joining, access and audit."
        actions={
          <Link
            to={`/organizations/${organizationId}`}
            className="rounded-control border border-line bg-surface px-3.5 py-2 text-sm font-medium text-secondary transition-colors hover:border-line-strong hover:bg-canvas hover:text-ink"
          >
            Back to organization
          </Link>
        }
      />

      <ErrorBanner error={joiningAction.error} />
      <ErrorBanner error={rotationAction.error} />
      <ErrorBanner error={invitationAction.error} />
      <ErrorBanner error={requestAction.error} />
      <ErrorBanner error={transferAction.error} />
      <StatusBanner>{statusMessage}</StatusBanner>

      {joinCode && (
        <div
          role="status"
          className="mb-6 rounded-panel border border-primary/25 bg-primary-tint px-4 py-3 text-sm text-primary"
        >
          <p className="font-mono font-medium">
            {joinCode.startsWith('Invitation token:') ? joinCode : `New join code: ${joinCode}`}
          </p>
          <span className="mt-1 block text-xs text-secondary">
            Copy it now; it is shown only once.
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Joining settings" description="Control how reporters join this organization.">
          <form onSubmit={handleJoining} className="space-y-4">
            <Select
              label="Visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
            >
              <option value="PRIVATE">PRIVATE</option>
              <option value="PUBLIC">PUBLIC</option>
            </Select>
            <div className="space-y-2 rounded-control border border-line bg-canvas p-3">
              <label className="flex items-center gap-2 text-sm text-secondary">
                <input
                  type="checkbox"
                  checked={directJoiningEnabled}
                  onChange={(event) => setDirectJoiningEnabled(event.target.checked)}
                />
                Allow direct joining
              </label>
              <label className="flex items-center gap-2 text-sm text-secondary">
                <input
                  type="checkbox"
                  checked={requireJoinCode}
                  onChange={(event) => setRequireJoinCode(event.target.checked)}
                />
                Require a join code
              </label>
            </div>
            <p className="text-xs text-muted">
              Private organizations cannot allow code-free direct joining.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={joiningAction.state === 'loading'}>
                {joiningAction.state === 'loading' ? 'Saving…' : 'Save settings'}
              </Button>
              <Button
                variant="secondary"
                disabled={rotationAction.state === 'loading' || !directJoiningEnabled}
                onClick={() => setConfirm({ type: 'rotate' })}
              >
                Rotate join code
              </Button>
            </div>
          </form>
        </Panel>

        <Panel
          title="Invitations"
          description="Admin and Reporter roles only. Tokens are shown once."
        >
          <form onSubmit={handleInvite} className="space-y-4">
            <Input
              label="Email"
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              required
            />
            <Select
              label="Role"
              ariaLabel="Invitation role"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value)}
            >
              {INVITABLE_ROLES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <Button type="submit" disabled={invitationAction.state === 'loading'}>
              {invitationAction.state === 'loading' ? 'Sending…' : 'Create invitation'}
            </Button>
          </form>
          <div className="mt-5 divide-y divide-line border-t border-line pt-2">
            {invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span>
                  <span className="font-medium text-ink">{invitation.invitedEmail}</span>
                  <span className="ml-2 text-xs text-muted">{invitation.intendedRole}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge
                    tone={
                      invitation.status === 'PENDING'
                        ? 'warning'
                        : invitation.status === 'ACCEPTED'
                          ? 'success'
                          : 'neutral'
                    }
                  >
                    {invitation.status}
                  </Badge>
                  {invitation.status === 'PENDING' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirm({ type: 'revoke', invitation })}
                      disabled={invitationAction.state === 'loading'}
                    >
                      Revoke
                    </Button>
                  )}
                </span>
              </div>
            ))}
            {invitations.length === 0 && (
              <p className="py-3 text-sm text-muted">No invitations yet.</p>
            )}
          </div>
        </Panel>

        <Panel
          title="Admin requests"
          description="Review requests from users seeking Admin access."
        >
          <div className="divide-y divide-line">
            {requests.map((request) => (
              <div key={request.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-ink">
                    {request.user?.name || request.userId}
                  </span>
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
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {request.reason || 'No reason provided'}
                </p>
                {request.status === 'PENDING' && (
                  <div className="mt-2.5 flex gap-2">
                    <Button
                      size="sm"
                      disabled={requestAction.state === 'loading'}
                      onClick={() => handleReview(request, 'approve')}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={requestAction.state === 'loading'}
                      onClick={() => handleReview(request, 'reject')}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {requests.length === 0 && <p className="text-sm text-muted">No Admin requests yet.</p>}
          </div>
        </Panel>

        <Panel title="Ownership and audit" description="Sensitive Owner-only actions.">
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-secondary" htmlFor="new-owner">
                Transfer ownership to
              </label>
              <select
                id="new-owner"
                value={newOwnerId}
                onChange={(event) => setNewOwnerId(event.target.value)}
                className="mt-1.5 w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              >
                <option value="">Select an active member</option>
                {transferCandidates.map((member) => (
                  <option key={member.id} value={member.userId}>
                    {member.user?.name || member.user?.email || member.userId} ({member.role})
                  </option>
                ))}
              </select>
              <div className="mt-2.5">
                <Button
                  variant="secondary"
                  disabled={!newOwnerId || transferAction.state === 'loading'}
                  onClick={() => setConfirm({ type: 'transfer' })}
                >
                  Transfer ownership
                </Button>
              </div>
            </div>
            <div className="border-t border-line pt-4">
              <h3 className="text-sm font-medium text-secondary">Recent audit activity</h3>
              <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                {auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex justify-between gap-3 rounded-control bg-canvas px-3 py-1.5 text-xs"
                  >
                    <span className="font-medium text-ink">{entry.action}</span>
                    <span className="text-muted">{new Date(entry.createdAt).toLocaleString()}</span>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-sm text-muted">No audit records yet.</p>
                )}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      {confirm?.type === 'rotate' && (
        <ConfirmDialog
          title="Rotate join code"
          message="The current join code will stop working immediately. Continue?"
          confirmLabel="Rotate"
          busy={rotationAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={handleRotate}
        />
      )}
      {confirm?.type === 'revoke' && (
        <ConfirmDialog
          title="Revoke invitation"
          message={`Revoke the invitation for ${confirm.invitation.invitedEmail}?`}
          confirmLabel="Revoke"
          busy={invitationAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => handleRevoke(confirm.invitation)}
        />
      )}
      {confirm?.type === 'transfer' && (
        <ConfirmDialog
          title="Transfer ownership"
          message="You will become an Admin and the selected member will become Owner. Continue?"
          confirmLabel="Transfer"
          busy={transferAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={handleTransfer}
        />
      )}
    </div>
  );
}

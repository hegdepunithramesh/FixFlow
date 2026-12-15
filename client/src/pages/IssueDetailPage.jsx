import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { usePermissions } from '../hooks/usePermissions';
import * as issueApi from '../services/issueApi';
import * as technicianApi from '../services/technicianApi';
import { ISSUE_CATEGORIES, ISSUE_PRIORITIES } from '../config/constants';
import { statusTone, priorityTone, NEXT_STATUSES } from '../utils/issuePresentation';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import CommentSection from '../components/CommentSection';
import ActivityTimeline from '../components/ActivityTimeline';

export default function IssueDetailPage() {
  const { organizationId, issueId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = usePermissions(organizationId);
  const loadAction = useAsyncAction();
  const updateAction = useAsyncAction();
  const assignAction = useAsyncAction();
  const statusAction = useAsyncAction();
  const deleteAction = useAsyncAction();
  const deleteSubmittingRef = useRef(false);
  const [issue, setIssue] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [category, setCategory] = useState('OTHER');
  const [priority, setPriority] = useState('MEDIUM');
  const [technicianId, setTechnicianId] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try {
      const result = await loadAction.run(() => issueApi.get(organizationId, issueId));
      setIssue(result);
      setCategory(result.category);
      setPriority(result.priority);
      setTechnicianId(result.assignedTechnicianId || '');
    } catch {
      // Error is displayed by the load action state.
    }
    // loadAction.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueId, organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!can('manageIssues')) return;
    technicianApi
      .directory({ limit: 100 })
      .then((result) => setTechnicians(result.items))
      .catch(() => setTechnicians([]));
  }, [can]);

  async function handleUpdate(event) {
    event.preventDefault();
    try {
      const updated = await updateAction.run(() =>
        issueApi.update(organizationId, issueId, { category, priority }),
      );
      setIssue(updated);
      setMessage('Issue details updated.');
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function performAssign(selectedTechnicianId) {
    try {
      const updated = await assignAction.run(() =>
        issueApi.assign(organizationId, issueId, selectedTechnicianId),
      );
      setIssue(updated);
      setConfirm(null);
      setMessage('Technician assignment updated.');
    } catch {
      // Form values are preserved so the operation can be retried.
    }
  }

  function handleAssign(event) {
    event.preventDefault();
    if (!technicianId) return;
    if (issue.assignedTechnicianId && issue.assignedTechnicianId !== technicianId) {
      setConfirm({ type: 'assign', technicianId });
      return;
    }
    performAssign(technicianId);
  }

  async function performStatus(nextStatus) {
    setMessage('');
    try {
      const updated = await statusAction.run(() =>
        issueApi.changeStatus(organizationId, issueId, nextStatus, reason.trim()),
      );
      setIssue(updated);
      setReason('');
      setConfirm(null);
      setMessage(`Status changed to ${nextStatus}.`);
    } catch {
      // Error is displayed by the action state.
    }
  }

  function handleStatus(nextStatus) {
    if (nextStatus === 'CLOSED') {
      setConfirm({ type: 'status', nextStatus });
      return;
    }
    performStatus(nextStatus);
  }

  async function performDelete() {
    if (deleteSubmittingRef.current) return;
    deleteSubmittingRef.current = true;
    setMessage('');
    try {
      await deleteAction.run(() => issueApi.softDelete(organizationId, issueId));
      setConfirm(null);
      navigate(`/organizations/${organizationId}/issues`, {
        state: {
          ...(location.state || {}),
          flash: `Issue #${issue.issueNumber} was moved to the Recycle Bin.`,
        },
      });
    } catch {
      // Error is displayed by the delete action state.
    } finally {
      deleteSubmittingRef.current = false;
    }
  }

  if (loadAction.state === 'loading') return <Spinner label="Loading issue…" />;
  if (loadAction.error || !issue) {
    return <ErrorBanner error={loadAction.error} onRetry={load} />;
  }

  const nextStatuses = NEXT_STATUSES[issue.status] || [];
  const isReopen = issue.status === 'RESOLVED' || issue.status === 'CLOSED';

  return (
    <div>
      <div className="mb-6">
        <Link
          to={`/organizations/${organizationId}/issues${
            location.state?.from ? `?${location.state.from}` : ''
          }`}
          className="text-sm text-primary hover:underline"
        >
          ← Back to issues
        </Link>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">
          #{issue.issueNumber} {issue.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(issue.status)}>{issue.status}</Badge>
          <Badge tone={priorityTone(issue.priority)}>{issue.priority}</Badge>
          <Badge tone="neutral">{issue.category}</Badge>
        </div>
      </div>

      <ErrorBanner error={updateAction.error} />
      <ErrorBanner error={assignAction.error} />
      <ErrorBanner error={statusAction.error} />
      <ErrorBanner error={deleteAction.error} />
      {message && (
        <div
          role="status"
          className="mb-4 rounded-control border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
        >
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-panel border border-line bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">Details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Reporter</dt>
              <dd className="text-secondary">{issue.reporter?.name || issue.reporterId}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Assigned technician</dt>
              <dd className="text-secondary">
                {issue.assignedTechnician?.name || issue.assignedTechnicianId || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Location</dt>
              <dd className="text-secondary">{issue.location || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Due date</dt>
              <dd className="text-secondary">
                {issue.dueDate ? new Date(issue.dueDate).toLocaleDateString() : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Created</dt>
              <dd className="text-secondary">{new Date(issue.createdAt).toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Updated</dt>
              <dd className="text-secondary">{new Date(issue.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-secondary">{issue.description}</p>
        </section>

        {can('manageIssues') && (
          <div className="space-y-6">
            <section className="rounded-panel border border-line bg-surface p-5">
              <h2 className="font-display text-base font-semibold text-ink">Issue settings</h2>
              <form onSubmit={handleUpdate} className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-secondary">Category</span>
                  <select
                    aria-label="Category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
                  >
                    {ISSUE_CATEGORIES.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-secondary">Priority</span>
                  <select
                    aria-label="Priority"
                    value={priority}
                    onChange={(event) => setPriority(event.target.value)}
                    className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
                  >
                    {ISSUE_PRIORITIES.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" disabled={updateAction.state === 'loading'}>
                  {updateAction.state === 'loading' ? 'Saving…' : 'Save changes'}
                </Button>
              </form>
            </section>

            <section className="rounded-panel border border-line bg-surface p-5">
              <h2 className="font-display text-base font-semibold text-ink">Assignment</h2>
              <form onSubmit={handleAssign} className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-secondary">
                    Verified technician
                  </span>
                  <select
                    aria-label="Technician"
                    value={technicianId}
                    onChange={(event) => setTechnicianId(event.target.value)}
                    className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <option value="">Select a technician</option>
                    {technicians.map((technician) => (
                      <option key={technician.id} value={technician.id}>
                        {technician.user?.name || 'Technician'} ({technician.id})
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" disabled={!technicianId || assignAction.state === 'loading'}>
                  {assignAction.state === 'loading' ? 'Assigning…' : 'Assign / reassign'}
                </Button>
              </form>
            </section>

            <section className="rounded-panel border border-line bg-surface p-5">
              <h2 className="font-display text-base font-semibold text-ink">Status</h2>
              <p className="mt-1 text-sm text-muted">Allowed next steps from {issue.status}.</p>
              {isReopen && (
                <div className="mt-4">
                  <Input
                    label="Reason (optional)"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {nextStatuses.map((next) => (
                  <Button
                    key={next}
                    disabled={statusAction.state === 'loading'}
                    onClick={() => handleStatus(next)}
                  >
                    {next === 'IN_PROGRESS' && isReopen ? `Reopen (${next})` : next}
                  </Button>
                ))}
              </div>
            </section>

            {can('deleteIssue') && (
              <section className="rounded-panel border border-danger/30 bg-surface p-5">
                <h2 className="font-display text-base font-semibold text-ink">Danger zone</h2>
                <p className="mt-1 text-sm text-muted">
                  Delete this issue to move it to the organization Recycle Bin.
                </p>
                <div className="mt-4">
                  <Button
                    variant="danger"
                    disabled={deleteAction.state === 'loading'}
                    onClick={() => setConfirm({ type: 'delete' })}
                  >
                    Delete issue
                  </Button>
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <CommentSection organizationId={organizationId} issueId={issueId} scope="organization" />
      <ActivityTimeline organizationId={organizationId} issueId={issueId} scope="organization" />

      {confirm?.type === 'assign' && (
        <ConfirmDialog
          title="Reassign issue"
          message="Reassign this issue to the selected technician? The current technician will lose access."
          confirmLabel="Reassign"
          busy={assignAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => performAssign(confirm.technicianId)}
        />
      )}
      {confirm?.type === 'status' && (
        <ConfirmDialog
          title="Close issue"
          message="Closing this issue records a closed date. Continue?"
          confirmLabel="Close issue"
          busy={statusAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={() => performStatus(confirm.nextStatus)}
        />
      )}
      {confirm?.type === 'delete' && (
        <ConfirmDialog
          title="Delete issue"
          message="Move this issue to the Recycle Bin? It will no longer appear in normal issue lists."
          confirmLabel="Move to Recycle Bin"
          busy={deleteAction.state === 'loading'}
          onCancel={() => setConfirm(null)}
          onConfirm={performDelete}
        />
      )}
    </div>
  );
}

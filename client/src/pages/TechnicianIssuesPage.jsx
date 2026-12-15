import { useCallback, useEffect, useState } from 'react';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as issueApi from '../services/issueApi';
import { statusTone, priorityTone } from '../utils/issuePresentation';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import CommentSection from '../components/CommentSection';
import ActivityTimeline from '../components/ActivityTimeline';

export default function TechnicianIssuesPage() {
  const listAction = useAsyncAction();
  const detailAction = useAsyncAction();
  const statusAction = useAsyncAction();
  const [issues, setIssues] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [selected, setSelected] = useState(null);
  const [showResolveConfirm, setShowResolveConfirm] = useState(false);

  const load = useCallback(
    async (nextPage = 1) => {
      try {
        const result = await listAction.run(() =>
          issueApi.listAssigned({ page: nextPage, limit: 20 }),
        );
        setIssues(result.items);
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
      } catch {
        // Error is displayed by the action state.
      }
    },
    // listAction.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function open(issueId) {
    try {
      setSelected(await detailAction.run(() => issueApi.getAssigned(issueId)));
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function markResolved() {
    try {
      const updated = await statusAction.run(() =>
        issueApi.changeAssignedStatus(selected.id, 'RESOLVED'),
      );
      setSelected(updated);
      setIssues((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setShowResolveConfirm(false);
    } catch {
      // Error is displayed by the status action state.
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-ink">My assigned issues</h1>
        <p className="mt-1 text-sm text-muted">
          Issues assigned to your global technician profile.
        </p>
      </div>

      <ErrorBanner error={listAction.error} onRetry={() => load(page)} />
      <ErrorBanner error={detailAction.error} />
      <ErrorBanner error={statusAction.error} />

      {listAction.state === 'loading' && <Spinner label="Loading assigned issues…" />}
      {listAction.state === 'ready' && issues.length === 0 && (
        <EmptyState
          title="No assigned issues"
          description="Issues assigned to you by an Owner or Admin will appear here."
        />
      )}

      {issues.length > 0 && (
        <div className="overflow-hidden rounded-panel border border-line bg-surface">
          {issues.map((issue) => (
            <div
              key={issue.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
            >
              <div>
                <p className="font-medium text-ink">
                  #{issue.issueNumber} {issue.title}
                </p>
                <p className="text-xs text-muted">
                  {issue.organization?.name || 'Organization'} · {issue.category}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={priorityTone(issue.priority)}>{issue.priority}</Badge>
                <Badge tone={statusTone(issue.status)}>{issue.status}</Badge>
                <Button variant="secondary" onClick={() => open(issue.id)}>
                  View
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted">
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={page <= 1 || listAction.state === 'loading'}
              onClick={() => load(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={page >= totalPages || listAction.state === 'loading'}
              onClick={() => load(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {selected && (
        <Modal title={`Issue #${selected.issueNumber}`} onClose={() => setSelected(null)}>
          <h3 className="font-display text-base font-semibold text-ink">{selected.title}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
            <Badge tone={priorityTone(selected.priority)}>{selected.priority}</Badge>
            <Badge tone="neutral">{selected.category}</Badge>
          </div>
          <p className="mt-3 text-sm text-secondary">{selected.description}</p>
          <p className="mt-3 text-xs text-muted">
            Reporter: {selected.reporter?.name || selected.reporterId} · Location:{' '}
            {selected.location || '—'}
          </p>
          <p className="mt-1 text-xs text-muted">
            Created {new Date(selected.createdAt).toLocaleString()} · Updated{' '}
            {new Date(selected.updatedAt).toLocaleString()}
          </p>
          <CommentSection issueId={selected.id} scope="technician" />
          <ActivityTimeline issueId={selected.id} scope="technician" />
          <div className="mt-5 flex justify-end gap-2">
            {selected.status === 'IN_PROGRESS' && (
              <Button
                disabled={statusAction.state === 'loading'}
                onClick={() => setShowResolveConfirm(true)}
              >
                {statusAction.state === 'loading' ? 'Updating…' : 'Mark resolved'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>
        </Modal>
      )}

      {showResolveConfirm && (
        <ConfirmDialog
          title="Mark issue resolved"
          message="Mark this assigned issue as RESOLVED? An Owner or Admin will close it later."
          confirmLabel="Mark resolved"
          busy={statusAction.state === 'loading'}
          onCancel={() => setShowResolveConfirm(false)}
          onConfirm={markResolved}
        />
      )}
    </div>
  );
}

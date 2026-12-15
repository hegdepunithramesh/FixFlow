import { useCallback, useEffect, useState } from 'react';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as activityApi from '../services/activityApi';
import { friendlyError, normalizeApiError } from '../utils/apiError';
import Button from './ui/Button';
import Spinner from './ui/Spinner';
import EmptyState from './ui/EmptyState';
import ErrorBanner from './ui/ErrorBanner';

const PAGE_SIZE = 20;

function messageFor(error) {
  const normalized = error?.code ? error : normalizeApiError(error);
  if (normalized.code === 'UNAUTHENTICATED') {
    return 'Your session has expired. Please sign in again.';
  }
  if (normalized.code === 'NETWORK_ERROR') {
    return 'Unable to connect. Check your connection and try again.';
  }
  if (normalized.status >= 500 || normalized.code === 'INTERNAL') {
    return 'Something went wrong on our side. Please try again.';
  }
  return friendlyError(normalized);
}

/** ErrorBanner expects a normalized error; override only the displayed message. */
function displayError(error) {
  if (!error) return null;
  const normalized = error?.code ? error : normalizeApiError(error);
  return { ...normalized, message: messageFor(normalized) };
}

function activityLabel(item) {
  if (item.type === 'STATUS_CHANGE') return 'Status changed';
  return item.action === 'REASSIGNED' ? 'Technician reassigned' : 'Technician assigned';
}

function technicianName(technician, id) {
  return technician?.name || id || 'Unassigned';
}

/**
 * Read-only view of the issue's existing statusHistory and assignmentHistory.
 * `scope="organization"` uses membership-scoped routes; `scope="technician"`
 * uses assignment-scoped routes. The backend derives all access rights.
 */
export default function ActivityTimeline({ organizationId, issueId, scope = 'organization' }) {
  const { state, error, run } = useAsyncAction();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  const listActivities = useCallback(
    (query) =>
      scope === 'technician'
        ? activityApi.listAssigned(issueId, query)
        : activityApi.list(organizationId, issueId, query),
    [scope, organizationId, issueId],
  );

  const load = useCallback(
    async (nextPage = 1) => {
      try {
        const result = await run(() => listActivities({ page: nextPage, limit: PAGE_SIZE }));
        setItems((current) => (nextPage === 1 ? result.items : [...current, ...result.items]));
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
      } catch {
        // Error is displayed by the action state.
      }
    },
    [run, listActivities],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  return (
    <section className="mt-6 rounded-panel border border-line bg-surface p-5 shadow-subtle">
      <h2 className="font-display text-base font-semibold text-ink">Activity</h2>

      <ErrorBanner error={displayError(error)} onRetry={() => load(page)} />

      {state === 'loading' && items.length === 0 && <Spinner label="Loading activity…" />}
      {state === 'ready' && items.length === 0 && (
        <EmptyState
          title="No activity yet"
          description="Status changes and technician assignments will appear here."
        />
      )}

      {items.length > 0 && (
        <ol className="mt-4 space-y-3">
          {items.map((item) => {
            const isStatus = item.type === 'STATUS_CHANGE';
            return (
              <li
                key={item.id}
                className={`rounded-control border px-4 py-3 ${
                  isStatus ? 'border-primary/25 bg-primary-tint/50' : 'border-line bg-canvas'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm">
                    <span
                      className={isStatus ? 'font-medium text-primary' : 'font-medium text-ink'}
                    >
                      {activityLabel(item)}
                    </span>
                    <span className="text-muted">
                      {' · '}
                      {item.actor?.name || item.actorId || 'Unknown user'}
                    </span>
                  </div>
                  <time dateTime={item.at} className="text-xs text-muted">
                    {new Date(item.at).toLocaleString()}
                  </time>
                </div>
                {isStatus ? (
                  <p className="mt-1.5 text-sm text-secondary">
                    {item.fromStatus || '—'} → {item.toStatus}
                    {item.reason ? <span className="text-muted"> · {item.reason}</span> : null}
                  </p>
                ) : (
                  <p className="mt-1.5 text-sm text-secondary">
                    {technicianName(item.previousTechnician, item.previousTechnicianId)} →{' '}
                    {technicianName(item.technician, item.technicianId)}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {page < totalPages && (
        <div className="mt-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={state === 'loading'}
            onClick={() => load(page + 1)}
          >
            {state === 'loading' ? 'Loading…' : 'Load more activity'}
          </Button>
        </div>
      )}
    </section>
  );
}

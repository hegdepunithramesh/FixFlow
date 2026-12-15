import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { usePermissions } from '../hooks/usePermissions';
import * as issueApi from '../services/issueApi';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';
import ConfirmDialog from '../components/ui/ConfirmDialog';

export default function RecycleBinPage() {
  const { organizationId } = useParams();
  const { can } = usePermissions(organizationId);
  const listAction = useAsyncAction();
  const restoreAction = useAsyncAction();
  const deleteAction = useAsyncAction();
  const submittingRef = useRef(false);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(
    async (nextPage = 1) => {
      try {
        const result = await listAction.run(() =>
          issueApi.listDeleted(organizationId, { page: nextPage, limit: 20 }),
        );
        setItems(result.items);
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
        setTotal(result.total ?? 0);
      } catch {
        // Error is displayed by the action state.
      }
    },
    // listAction.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [organizationId],
  );

  useEffect(() => {
    if (can('viewRecycleBin')) load(1);
  }, [can, load]);

  const actionBusy =
    listAction.state === 'loading' ||
    restoreAction.state === 'loading' ||
    deleteAction.state === 'loading';

  async function handleRestore(item) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setMessage('');
    try {
      await restoreAction.run(() => issueApi.restore(organizationId, item.id));
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setTotal((current) => Math.max(0, current - 1));
      setMessage(`Issue #${item.issueNumber} was restored and now appears in the issue list.`);
    } catch {
      // Error is displayed by the action state.
    } finally {
      submittingRef.current = false;
    }
  }

  async function handlePermanentDelete() {
    if (!confirmDelete || submittingRef.current) return;
    submittingRef.current = true;
    setMessage('');
    try {
      await deleteAction.run(() => issueApi.permanentDelete(organizationId, confirmDelete.id));
      const deleted = confirmDelete;
      setConfirmDelete(null);
      setMessage(`Issue #${deleted.issueNumber} was permanently deleted.`);
      await load(items.length === 1 && page > 1 ? page - 1 : page);
    } catch {
      // Error is displayed by the action state; the dialog stays open for retry.
    } finally {
      submittingRef.current = false;
    }
  }

  if (!can('viewRecycleBin')) {
    return (
      <EmptyState
        title="Not available"
        description="Only Owners and Admins can view this organization's Recycle Bin."
      />
    );
  }

  return (
    <div>
      <PageHeader
        title="Recycle Bin"
        description="Issues that were moved out of the normal issue list. Restore an issue to make it visible again, or permanently delete it. Permanently deleted issues cannot be recovered."
        backTo={`/organizations/${organizationId}/issues`}
        backLabel="Back to issues"
      />

      <ErrorBanner error={listAction.error} onRetry={() => load(page)} />
      <ErrorBanner error={restoreAction.error} />
      <ErrorBanner error={deleteAction.error} />
      <StatusBanner>{message}</StatusBanner>

      {listAction.state === 'loading' && <Spinner label="Loading Recycle Bin…" />}
      {listAction.state === 'ready' && items.length === 0 && (
        <EmptyState
          title="Recycle Bin is empty"
          description="Issues deleted by an Owner or Admin will appear here."
        />
      )}

      {items.length > 0 && (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface shadow-subtle">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Deleted date</th>
                <th className="px-4 py-3">Deleted by</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-line transition-colors last:border-b-0 hover:bg-canvas/40"
                >
                  <td className="px-4 py-3.5 font-medium text-ink">
                    #{item.issueNumber} {item.title}
                  </td>
                  <td className="px-4 py-3.5 text-secondary">
                    {item.deletedAt ? new Date(item.deletedAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-secondary">
                    {item.deletedByUser?.name || item.deletedBy || '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() => handleRestore(item)}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() => setConfirmDelete(item)}
                      >
                        Delete permanently
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">
            {total} deleted issue{total === 1 ? '' : 's'} · Page {page} of {totalPages || 1}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || listAction.state === 'loading'}
              onClick={() => load(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || listAction.state === 'loading'}
              onClick={() => load(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete permanently"
          message={`Permanently delete issue #${confirmDelete.issueNumber} (“${confirmDelete.title}”)? This removes the issue and its comments and cannot be undone.`}
          confirmLabel="Delete permanently"
          busy={deleteAction.state === 'loading'}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={handlePermanentDelete}
        />
      )}
    </div>
  );
}

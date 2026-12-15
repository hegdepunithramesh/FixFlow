import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { usePermissions } from '../hooks/usePermissions';
import * as issueApi from '../services/issueApi';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';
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
      // Reload so totals and pagination stay accurate.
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
      <div className="mb-6">
        <Link
          to={`/organizations/${organizationId}/issues`}
          className="text-sm text-primary hover:underline"
        >
          ← Back to issues
        </Link>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">Recycle Bin</h1>
        <p className="mt-1 text-sm text-muted">
          Issues that were moved out of the normal issue list. Restore an issue to make it visible
          again, or permanently delete it. Permanently deleted issues cannot be recovered.
        </p>
      </div>

      <ErrorBanner error={listAction.error} onRetry={() => load(page)} />
      <ErrorBanner error={restoreAction.error} />
      <ErrorBanner error={deleteAction.error} />
      {message && (
        <div
          role="status"
          className="mb-4 rounded-control border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
        >
          {message}
        </div>
      )}

      {listAction.state === 'loading' && <Spinner label="Loading Recycle Bin…" />}
      {listAction.state === 'ready' && items.length === 0 && (
        <EmptyState
          title="Recycle Bin is empty"
          description="Issues deleted by an Owner or Admin will appear here."
        />
      )}

      {items.length > 0 && (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Deleted date</th>
                <th className="px-4 py-3">Deleted by</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3 font-medium text-ink">
                    #{item.issueNumber} {item.title}
                  </td>
                  <td className="px-4 py-3 text-secondary">
                    {item.deletedAt ? new Date(item.deletedAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-3 text-secondary">
                    {item.deletedByUser?.name || item.deletedBy || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="secondary"
                        disabled={actionBusy}
                        onClick={() => handleRestore(item)}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="danger"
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

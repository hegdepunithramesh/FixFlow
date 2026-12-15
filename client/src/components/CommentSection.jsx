import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as commentApi from '../services/commentApi';
import { friendlyError, normalizeApiError } from '../utils/apiError';
import Button from './ui/Button';
import Textarea from './ui/Textarea';
import Spinner from './ui/Spinner';
import EmptyState from './ui/EmptyState';
import ErrorBanner from './ui/ErrorBanner';
import ConfirmDialog from './ui/ConfirmDialog';

const PAGE_SIZE = 20;
const { MAX_COMMENT_LENGTH } = commentApi;

function messageFor(error) {
  const normalized = error?.code ? error : normalizeApiError(error);
  if (normalized.code === 'VALIDATION_ERROR') {
    const detail = normalized.details?.content?.[0];
    if (detail) return detail;
  }
  if (normalized.code === 'UNAUTHENTICATED') {
    return 'Your session has expired. Please sign in again.';
  }
  if (normalized.code === 'NOT_FOUND') {
    return 'This issue or its discussion is no longer available.';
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

function validationMessage(content) {
  if (!content) return 'Comment cannot be empty.';
  if (content.length > MAX_COMMENT_LENGTH) {
    return `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`;
  }
  return '';
}

/**
 * Shared discussion UI. `scope="organization"` uses membership-scoped routes;
 * `scope="technician"` uses assignment-scoped routes. All authorization and
 * identity decisions are made by the backend.
 */
export default function CommentSection({ organizationId, issueId, scope = 'organization' }) {
  const { user } = useAuth();
  const { state: listState, error: listError, run: runList } = useAsyncAction();
  const { error: createError, run: runCreate } = useAsyncAction();
  const { error: editApiError, run: runEdit } = useAsyncAction();
  const { state: deleteState, error: deleteError, run: runDelete } = useAsyncAction();
  const [comments, setComments] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [editError, setEditError] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const submittingRef = useRef(false);
  const editSubmittingRef = useRef(false);

  const listComments = useCallback(
    (query) =>
      scope === 'technician'
        ? commentApi.listAssigned(issueId, query)
        : commentApi.list(organizationId, issueId, query),
    [scope, organizationId, issueId],
  );
  const createComment = useCallback(
    (content) =>
      scope === 'technician'
        ? commentApi.createAssigned(issueId, content)
        : commentApi.create(organizationId, issueId, content),
    [scope, organizationId, issueId],
  );
  const updateComment = useCallback(
    (commentId, content) =>
      scope === 'technician'
        ? commentApi.updateAssigned(issueId, commentId, content)
        : commentApi.update(organizationId, issueId, commentId, content),
    [scope, organizationId, issueId],
  );
  const removeComment = useCallback(
    (commentId) =>
      scope === 'technician'
        ? commentApi.removeAssigned(issueId, commentId)
        : commentApi.remove(organizationId, issueId, commentId),
    [scope, organizationId, issueId],
  );

  const load = useCallback(
    async (nextPage = 1) => {
      try {
        const result = await runList(() => listComments({ page: nextPage, limit: PAGE_SIZE }));
        setComments((current) => (nextPage === 1 ? result.items : [...current, ...result.items]));
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
      } catch {
        // Error is displayed by the list action state.
      }
    },
    [runList, listComments],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  async function handleCreate(event) {
    event.preventDefault();
    if (submittingRef.current) return;

    const content = draft.trim();
    const problem = validationMessage(content);
    if (problem) {
      setDraftError(problem);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setDraftError('');
    try {
      const created = await runCreate(() => createComment(content));
      setComments((current) => [...current, created]);
      setDraft('');
    } catch {
      // Keep the typed content so the user can retry after a failure.
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function startEdit(comment) {
    setEditingId(comment.id);
    setEditText(comment.content);
    setEditError('');
  }

  async function handleEdit(event, comment) {
    event.preventDefault();
    if (editSubmittingRef.current) return;

    const content = editText.trim();
    const problem = validationMessage(content);
    if (problem) {
      setEditError(problem);
      return;
    }

    editSubmittingRef.current = true;
    setEditSubmitting(true);
    setEditError('');
    try {
      const updated = await runEdit(() => updateComment(comment.id, content));
      setComments((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setEditingId(null);
    } catch {
      // Keep the edit form and its content so the operation can be retried.
    } finally {
      editSubmittingRef.current = false;
      setEditSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await runDelete(() => removeComment(deleteTarget.id));
      setComments((current) => current.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      // Error is displayed by the delete action state; keep the confirmation open.
    }
  }

  return (
    <section className="mt-6 rounded-panel border border-line bg-surface p-5 shadow-subtle">
      <h2 className="font-display text-base font-semibold text-ink">Discussion</h2>

      <ErrorBanner error={displayError(listError)} onRetry={() => load(page)} />
      <ErrorBanner error={displayError(createError)} />
      <ErrorBanner error={displayError(editApiError)} />
      <ErrorBanner error={displayError(deleteError)} />

      <form onSubmit={handleCreate} className="mt-4 space-y-2.5">
        <Textarea
          label="Add a comment"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (draftError) setDraftError('');
          }}
          maxLength={MAX_COMMENT_LENGTH}
          rows={3}
          placeholder="Share an update or ask a question…"
        />
        {draftError && <p className="text-xs text-danger">{draftError}</p>}
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-xs text-muted">
            {draft.length}/{MAX_COMMENT_LENGTH} characters
          </span>
          <Button type="submit" size="sm" disabled={submitting || listState === 'loading'}>
            {submitting ? 'Posting…' : 'Post comment'}
          </Button>
        </div>
      </form>

      <div className="mt-6 space-y-3">
        {listState === 'loading' && comments.length === 0 && <Spinner label="Loading comments…" />}
        {listState === 'ready' && comments.length === 0 && (
          <EmptyState
            title="No comments yet"
            description="Be the first to join the discussion for this issue."
          />
        )}
        {comments.map((comment) => {
          const isOwn = String(comment.authorId) === String(user?.id);
          return (
            <article
              key={comment.id}
              className="rounded-control border border-line bg-canvas px-4 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-muted">
                  <span className="font-medium text-ink">
                    {comment.author?.name || 'Former member'}
                  </span>
                  {' · '}
                  <time dateTime={comment.createdAt}>
                    {new Date(comment.createdAt).toLocaleString()}
                  </time>
                  {comment.editedAt && <span> (edited)</span>}
                </div>
                {isOwn && editingId !== comment.id && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => startEdit(comment)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(comment)}>
                      Delete
                    </Button>
                  </div>
                )}
              </div>

              {editingId === comment.id ? (
                <form onSubmit={(event) => handleEdit(event, comment)} className="mt-3 space-y-2">
                  <Textarea
                    label="Edit comment"
                    value={editText}
                    onChange={(event) => {
                      setEditText(event.target.value);
                      if (editError) setEditError('');
                    }}
                    maxLength={MAX_COMMENT_LENGTH}
                    rows={3}
                  />
                  {editError && <p className="text-xs text-danger">{editError}</p>}
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={editSubmitting}
                      onClick={() => {
                        setEditingId(null);
                        setEditError('');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={editSubmitting}>
                      {editSubmitting ? 'Saving…' : 'Save comment'}
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-secondary">
                  {comment.content}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {page < totalPages && (
        <div className="mt-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={listState === 'loading'}
            onClick={() => load(page + 1)}
          >
            {listState === 'loading' ? 'Loading…' : 'Load more comments'}
          </Button>
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete comment"
          message="Delete this comment? This cannot be undone."
          confirmLabel="Delete comment"
          busy={deleteState === 'loading'}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />
      )}
    </section>
  );
}

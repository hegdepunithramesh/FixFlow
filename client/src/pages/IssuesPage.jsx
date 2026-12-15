import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { usePermissions } from '../hooks/usePermissions';
import * as issueApi from '../services/issueApi';
import * as technicianApi from '../services/technicianApi';
import { ISSUE_CATEGORIES, ISSUE_PRIORITIES, ISSUE_STATUSES } from '../config/constants';
import { statusTone, priorityTone } from '../utils/issuePresentation';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';

const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'OTHER',
  priority: 'MEDIUM',
  dueDate: '',
  location: '',
};

const FILTER_KEYS = ['q', 'status', 'priority', 'category', 'assigned', 'page'];

export default function IssuesPage() {
  const { organizationId } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { can, role } = usePermissions(organizationId);
  const listAction = useAsyncAction();
  const createAction = useAsyncAction();
  const [issues, setIssues] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [technicians, setTechnicians] = useState([]);
  const [searchDraft, setSearchDraft] = useState(searchParams.get('q') || '');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || '';
  const priority = searchParams.get('priority') || '';
  const category = searchParams.get('category') || '';
  const assigned = searchParams.get('assigned') || '';
  const queryString = searchParams.toString();

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  function updateParams(changes) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setSearchParams(next);
  }

  function clearFilters() {
    setSearchDraft('');
    setSearchParams(new URLSearchParams());
  }

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  useEffect(() => {
    async function loadTechnicians() {
      try {
        const result = await technicianApi.directory({ limit: 100 });
        setTechnicians(result.items || []);
      } catch {
        setTechnicians([]);
      }
    }
    loadTechnicians();
  }, []);

  const load = useCallback(
    async (nextPage = Number(searchParams.get('page') || 1)) => {
      try {
        const result = await listAction.run(() =>
          issueApi.list(organizationId, {
            page: nextPage,
            limit: 20,
            q: q || undefined,
            status: status || undefined,
            priority: priority || undefined,
            category: category || undefined,
            assignedTechnicianId: assigned && assigned !== 'unassigned' ? assigned : undefined,
            unassigned: assigned === 'unassigned' ? 'true' : undefined,
          }),
        );
        setIssues(result.items);
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
        setTotal(result.total ?? 0);
      } catch {
        // Error is displayed by the list action state.
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [organizationId, queryString],
  );

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId, queryString]);

  async function handleCreate(event) {
    event.preventDefault();
    if (form.title.trim().length < 3) {
      setFormError('Enter a title with at least 3 characters.');
      return;
    }
    if (form.description.trim().length < 10) {
      setFormError('Describe the issue in at least 10 characters.');
      return;
    }
    setFormError('');
    try {
      await createAction.run(() =>
        issueApi.create(organizationId, {
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category,
          priority: form.priority,
          ...(form.dueDate ? { dueDate: new Date(form.dueDate).toISOString() } : {}),
          ...(form.location.trim() ? { location: form.location.trim() } : {}),
        }),
      );
      setShowCreate(false);
      setForm(EMPTY_FORM);
      await load(1);
    } catch {
      // Form values are preserved so the user can retry.
    }
  }

  const hasFilters = FILTER_KEYS.some((key) => key !== 'page' && searchParams.has(key));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Issues</h1>
          <p className="mt-1 text-sm text-muted">
            {role === 'REPORTER'
              ? 'Issues you reported in this organization.'
              : 'Issues reported across this organization.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('viewRecycleBin') && (
            <Link
              to={`/organizations/${organizationId}/recycle-bin`}
              className="inline-flex items-center rounded-control border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:bg-canvas"
            >
              Recycle Bin
            </Link>
          )}
          {can('createIssue') && <Button onClick={() => setShowCreate(true)}>New issue</Button>}
        </div>
      </div>

      {location.state?.flash && (
        <div
          role="status"
          className="mb-4 rounded-panel border border-success/20 bg-success/5 px-3 py-2 text-sm text-success"
        >
          {location.state.flash}
        </div>
      )}

      <form
        className="mb-5 grid gap-3 rounded-panel border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          updateParams({ q: searchDraft.trim() });
        }}
      >
        <Input
          label="Search number or title"
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
          placeholder="#12 or leaking tap"
        />
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-secondary">Status</span>
          <select
            aria-label="Status filter"
            value={status}
            onChange={(event) => updateParams({ status: event.target.value })}
            className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">All statuses</option>
            {ISSUE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-secondary">Priority</span>
          <select
            aria-label="Priority filter"
            value={priority}
            onChange={(event) => updateParams({ priority: event.target.value })}
            className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">All priorities</option>
            {ISSUE_PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-secondary">Category</span>
          <select
            aria-label="Category filter"
            value={category}
            onChange={(event) => updateParams({ category: event.target.value })}
            className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">All categories</option>
            {ISSUE_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-secondary">Assigned technician</span>
          <select
            aria-label="Assigned technician filter"
            value={assigned}
            onChange={(event) => updateParams({ assigned: event.target.value })}
            className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Any assignment</option>
            <option value="unassigned">Unassigned</option>
            {technicians.map((technician) => (
              <option key={technician.id} value={technician.id}>
                {technician.user?.name || 'Technician'}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit" disabled={listAction.state === 'loading'}>
            {listAction.state === 'loading' ? 'Searching…' : 'Apply search'}
          </Button>
          <Button type="button" variant="secondary" onClick={clearFilters} disabled={!hasFilters}>
            Clear all
          </Button>
        </div>
      </form>

      <ErrorBanner error={listAction.error} onRetry={() => load(page)} />
      <ErrorBanner error={createAction.error} />

      {listAction.state === 'loading' && <Spinner label="Loading issues…" />}
      {listAction.state === 'ready' && issues.length === 0 && (
        <EmptyState
          title={hasFilters ? 'No issues match your filters' : 'No issues yet'}
          description={
            hasFilters ? 'Try changing or clearing the filters above.' : 'Report the first issue.'
          }
          action={
            hasFilters ? (
              <Button onClick={clearFilters}>Clear filters</Button>
            ) : can('createIssue') ? (
              <Button onClick={() => setShowCreate(true)}>Report issue</Button>
            ) : null
          }
        />
      )}

      {issues.length > 0 && (
        <div className="overflow-hidden rounded-panel border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assignee</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <tr key={issue.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3">
                    <Link
                      to={`/organizations/${organizationId}/issues/${issue.id}`}
                      state={{ from: queryString }}
                      className="font-medium text-ink hover:text-primary"
                    >
                      #{issue.issueNumber} {issue.title}
                    </Link>
                    <p className="text-xs text-muted">{issue.reporter?.name || issue.reporterId}</p>
                  </td>
                  <td className="px-4 py-3 text-secondary">{issue.category}</td>
                  <td className="px-4 py-3">
                    <Badge tone={priorityTone(issue.priority)}>{issue.priority}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(issue.status)}>{issue.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-secondary">
                    {issue.assignedTechnician?.name || issue.assignedTechnicianId || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {issues.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted">
            {total} issue{total === 1 ? '' : 's'} · Page {page} of {totalPages || 1}
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={page <= 1 || listAction.state === 'loading'}
              onClick={() => updateParams({ page: String(page - 1) })}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={page >= totalPages || listAction.state === 'loading'}
              onClick={() => updateParams({ page: String(page + 1) })}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {showCreate && (
        <Modal title="Report an issue" onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              label="Title"
              value={form.title}
              onChange={(event) => setField('title', event.target.value)}
              error={formError}
              required
            />
            <Textarea
              label="Description"
              rows={3}
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
              required
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-secondary">Category</span>
              <select
                aria-label="Category"
                value={form.category}
                onChange={(event) => setField('category', event.target.value)}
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
                value={form.priority}
                onChange={(event) => setField('priority', event.target.value)}
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {ISSUE_PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Due date (optional)"
              type="date"
              value={form.dueDate}
              onChange={(event) => setField('dueDate', event.target.value)}
            />
            <Input
              label="Location (optional)"
              value={form.location}
              onChange={(event) => setField('location', event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createAction.state === 'loading'}>
                {createAction.state === 'loading' ? 'Creating…' : 'Create issue'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

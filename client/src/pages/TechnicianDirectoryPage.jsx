import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as technicianApi from '../services/technicianApi';
import { TECHNICIAN_SPECIALIZATIONS } from '../config/constants';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';

const EMPTY_FILTERS = {
  q: '',
  specialization: '',
  serviceArea: '',
  city: '',
  state: '',
};

export default function TechnicianDirectoryPage() {
  const action = useAsyncAction();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 });

  const setField = (field, value) => setFilters((current) => ({ ...current, [field]: value }));

  const load = useCallback(
    async (nextPage = 1, nextFilters = applied) => {
      try {
        const data = await action.run(() =>
          technicianApi.directory({
            q: nextFilters.q || undefined,
            specialization: nextFilters.specialization || undefined,
            serviceArea: nextFilters.serviceArea || undefined,
            city: nextFilters.city || undefined,
            state: nextFilters.state || undefined,
            page: nextPage,
            limit: 20,
          }),
        );
        setResult(data);
        setPage(data.page ?? nextPage);
      } catch {
        // Error is displayed by the action state.
      }
    },
    // action.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applied],
  );

  useEffect(() => {
    load(1, applied);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied]);

  function handleSearch(event) {
    event.preventDefault();
    setApplied({ ...filters });
    setPage(1);
  }

  function handleReset() {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Technician directory</h1>
          <p className="mt-1 text-sm text-muted">
            Verified technicians who are currently available.
          </p>
        </div>
        <Link
          to="/technician/profile"
          className="rounded-control border border-line px-3 py-2 text-sm text-secondary hover:bg-canvas"
        >
          My technician profile
        </Link>
      </div>

      <form
        onSubmit={handleSearch}
        className="mb-6 rounded-panel border border-line bg-surface p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Search"
            value={filters.q}
            onChange={(event) => setField('q', event.target.value)}
            placeholder="Description, skills or location"
          />
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-secondary">Specialization</span>
            <select
              aria-label="Specialization"
              value={filters.specialization}
              onChange={(event) => setField('specialization', event.target.value)}
              className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">All specializations</option>
              {TECHNICIAN_SPECIALIZATIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Service area"
            value={filters.serviceArea}
            onChange={(event) => setField('serviceArea', event.target.value)}
          />
          <Input
            label="City"
            value={filters.city}
            onChange={(event) => setField('city', event.target.value)}
          />
          <Input
            label="State"
            value={filters.state}
            onChange={(event) => setField('state', event.target.value)}
          />
        </div>
        <div className="mt-4 flex gap-2">
          <Button type="submit" disabled={action.state === 'loading'}>
            {action.state === 'loading' ? 'Searching…' : 'Search'}
          </Button>
          <Button type="button" variant="secondary" onClick={handleReset}>
            Reset
          </Button>
        </div>
      </form>

      <ErrorBanner error={action.error} onRetry={() => load(page)} />

      {action.state === 'loading' && <Spinner label="Loading technicians…" />}

      {action.state === 'ready' && result.items.length === 0 && (
        <EmptyState
          title="No technicians found"
          description="Try different filters, or check back when more profiles are verified."
        />
      )}

      {result.items.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {result.items.map((technician) => (
            <article
              key={technician.id}
              className="rounded-panel border border-line bg-surface p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-ink">
                    {technician.user?.name || 'Technician'}
                  </h2>
                  <p className="text-xs text-muted">
                    {[technician.currentLocation?.city, technician.currentLocation?.state]
                      .filter(Boolean)
                      .join(', ') || 'Location not provided'}
                  </p>
                </div>
                <Badge tone={technician.availability === 'AVAILABLE' ? 'success' : 'neutral'}>
                  {technician.availability}
                </Badge>
              </div>
              <p className="mt-3 text-sm text-secondary">{technician.description}</p>
              <dl className="mt-3 space-y-2 text-sm">
                <div>
                  <dt className="inline text-muted">Specializations: </dt>
                  <dd className="inline text-secondary">
                    {(technician.specializations ?? []).join(', ') || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted">Skills: </dt>
                  <dd className="inline text-secondary">
                    {(technician.skills ?? []).join(', ') || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted">Experience: </dt>
                  <dd className="inline text-secondary">{technician.experienceYears} years</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Service areas: </dt>
                  <dd className="inline text-secondary">
                    {(technician.serviceAreas ?? []).join(', ') || '—'}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}

      {result.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">
            Page {result.page} of {result.totalPages} · {result.total} technicians
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={page <= 1 || action.state === 'loading'}
              onClick={() => load(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={page >= result.totalPages || action.state === 'loading'}
              onClick={() => load(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useOrganization } from '../context/OrganizationContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as organizationApi from '../services/organizationApi';
import { ORGANIZATION_TYPES, ORGANIZATION_VISIBILITIES } from '../config/constants';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';

const EMPTY_ORG = {
  name: '',
  type: 'other',
  description: '',
  address: '',
  city: '',
  state: '',
  pinCode: '',
  visibility: 'PRIVATE',
  directJoiningEnabled: false,
  requireJoinCode: false,
};

export default function OrganizationsPage() {
  const navigate = useNavigate();
  const {
    organizations,
    listState,
    error,
    loadOrganizations,
    clearOrganizationData,
    selectOrganization,
  } = useOrganization();
  const createAction = useAsyncAction();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_ORG);
  const [formError, setFormError] = useState('');

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    clearOrganizationData();
    loadOrganizations();
  }, [clearOrganizationData, loadOrganizations]);

  async function handleCreate(event) {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      setFormError('Enter a name with at least 2 characters.');
      return;
    }
    if (!form.address.trim() || !form.city.trim() || !form.state.trim() || !form.pinCode.trim()) {
      setFormError('Complete the address fields.');
      return;
    }
    setFormError('');
    try {
      const result = await createAction.run(() =>
        organizationApi.create({
          name: form.name.trim(),
          type: form.type,
          description: form.description.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pinCode: form.pinCode.trim(),
          visibility: form.visibility,
          joining: {
            directJoiningEnabled: form.directJoiningEnabled,
            requireJoinCode: form.requireJoinCode,
          },
        }),
      );
      setShowCreate(false);
      setForm(EMPTY_ORG);
      await loadOrganizations();
      await selectOrganization(result.organization.id);
      navigate(`/organizations/${result.organization.id}`);
    } catch {
      // Error is displayed by the action state.
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Organizations</h1>
          <p className="mt-1 text-sm text-muted">Workspaces you actively belong to.</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/discover"
            className="inline-flex items-center rounded-control border border-line bg-surface px-3 py-2 text-sm font-medium text-secondary hover:bg-canvas"
          >
            Discover organizations
          </Link>
          <Button onClick={() => setShowCreate(true)}>New organization</Button>
        </div>
      </div>

      <ErrorBanner error={error} onRetry={loadOrganizations} />
      <ErrorBanner error={createAction.error} />

      {listState === 'loading' && <Spinner label="Loading organizations…" />}

      {listState === 'ready' && organizations.length === 0 && (
        <EmptyState
          title="No organizations yet"
          description="Create one, or discover an organization you can join."
          action={<Button onClick={() => setShowCreate(true)}>Create organization</Button>}
        />
      )}

      {listState === 'ready' && organizations.length > 0 && (
        <div className="overflow-hidden rounded-panel border border-line bg-surface">
          {organizations.map((organization) => (
            <div
              key={organization.id}
              className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-b-0"
            >
              <div>
                <Link
                  to={`/organizations/${organization.id}`}
                  onClick={() => selectOrganization(organization.id)}
                  className="font-medium text-ink hover:text-primary"
                >
                  {organization.name}
                </Link>
                <p className="text-xs text-muted">
                  {organization.slug}
                  {organization.city ? ` · ${organization.city}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={organization.visibility === 'PUBLIC' ? 'primary' : 'neutral'}>
                  {organization.visibility || 'PRIVATE'}
                </Badge>
                <Badge tone={organization.status === 'ACTIVE' ? 'success' : 'neutral'}>
                  {organization.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <Modal title="Create organization" onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              label="Name"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              error={formError}
              required
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-secondary">Type</span>
              <select
                aria-label="Organization type"
                value={form.type}
                onChange={(event) => setField('type', event.target.value)}
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {ORGANIZATION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
            <Textarea
              label="Description"
              rows={2}
              value={form.description}
              onChange={(event) => setField('description', event.target.value)}
            />
            <Input
              label="Address"
              value={form.address}
              onChange={(event) => setField('address', event.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="City"
                value={form.city}
                onChange={(event) => setField('city', event.target.value)}
                required
              />
              <Input
                label="State"
                value={form.state}
                onChange={(event) => setField('state', event.target.value)}
                required
              />
            </div>
            <Input
              label="PIN code"
              value={form.pinCode}
              onChange={(event) => setField('pinCode', event.target.value)}
              required
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-secondary">Visibility</span>
              <select
                aria-label="Visibility"
                value={form.visibility}
                onChange={(event) => setField('visibility', event.target.value)}
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink"
              >
                {ORGANIZATION_VISIBILITIES.map((visibility) => (
                  <option key={visibility} value={visibility}>
                    {visibility}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input
                type="checkbox"
                checked={form.directJoiningEnabled}
                onChange={(event) => setField('directJoiningEnabled', event.target.checked)}
              />
              Allow direct joining
            </label>
            <label className="flex items-center gap-2 text-sm text-secondary">
              <input
                type="checkbox"
                checked={form.requireJoinCode}
                onChange={(event) => setField('requireJoinCode', event.target.checked)}
              />
              Require a join code
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createAction.state === 'loading'}>
                {createAction.state === 'loading' ? 'Creating…' : 'Create'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

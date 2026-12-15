import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useOrganization } from '../context/OrganizationContext';
import { usePermissions } from '../hooks/usePermissions';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as organizationApi from '../services/organizationApi';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';
import ConfirmDialog from '../components/ui/ConfirmDialog';

export default function OrganizationDetailPage() {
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
  const { can } = usePermissions();
  const updateAction = useAsyncAction();
  const archiveAction = useAsyncAction();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [showArchive, setShowArchive] = useState(false);

  useEffect(() => {
    selectOrganization(organizationId);
  }, [organizationId, selectOrganization]);

  useEffect(() => {
    setName(organization?.name ?? '');
    setDescription(organization?.description ?? '');
  }, [organization]);

  const owner = members.find((member) => member.role === 'OWNER');

  async function handleUpdate(event) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFormError('Enter a name with at least 2 characters.');
      return;
    }
    setFormError('');
    setSuccess('');
    try {
      const updated = await updateAction.run(() =>
        organizationApi.update(organizationId, { name, description }),
      );
      setOrganization(updated);
      setSuccess('Organization details saved.');
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleArchive() {
    try {
      const archived = await archiveAction.run(() => organizationApi.archive(organizationId));
      setOrganization(archived);
      setShowArchive(false);
      loadOrganizations();
    } catch {
      // Error is displayed by the action state.
    }
  }

  if (detailState === 'loading') return <Spinner label="Loading organization…" />;

  if (detailState === 'error') {
    return <ErrorBanner error={error} onRetry={() => selectOrganization(organizationId)} />;
  }

  if (detailState === 'forbidden') {
    return (
      <div className="rounded-panel border border-line bg-surface p-6 text-sm text-secondary shadow-subtle">
        You do not have access to this organization.
      </div>
    );
  }

  if (!organization) return null;

  return (
    <div>
      <PageHeader
        title={organization.name}
        description={organization.slug}
        badges={
          <>
            <Badge tone={organization.status === 'ACTIVE' ? 'success' : 'neutral'}>
              {organization.status}
            </Badge>
            {role && <Badge tone="primary">{role}</Badge>}
          </>
        }
        actions={
          <>
            <Link
              to={`/organizations/${organizationId}/issues`}
              className="rounded-control bg-primary px-3.5 py-2 text-sm font-medium text-surface shadow-subtle transition-colors hover:bg-primary-hover"
            >
              Issues
            </Link>
            <Link
              to={`/organizations/${organizationId}/members`}
              className="rounded-control border border-line bg-surface px-3.5 py-2 text-sm font-medium text-secondary transition-colors hover:border-line-strong hover:bg-canvas hover:text-ink"
            >
              Members
            </Link>
            {can('manageJoining') && (
              <Link
                to={`/organizations/${organizationId}/settings`}
                className="rounded-control border border-line bg-surface px-3.5 py-2 text-sm font-medium text-secondary transition-colors hover:border-line-strong hover:bg-canvas hover:text-ink"
              >
                Settings
              </Link>
            )}
          </>
        }
      />

      <ErrorBanner error={updateAction.error} />
      <ErrorBanner error={archiveAction.error} />
      <StatusBanner>{success}</StatusBanner>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-panel border border-line bg-surface px-4 py-3 shadow-subtle">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Active members</p>
          <p className="mt-1 font-display text-xl font-semibold text-ink">{members.length}</p>
        </div>
        <div className="rounded-panel border border-line bg-surface px-4 py-3 shadow-subtle">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Visibility</p>
          <p className="mt-1 font-display text-base font-semibold text-ink">
            {organization.visibility || 'PRIVATE'}
          </p>
        </div>
        <div className="rounded-panel border border-line bg-surface px-4 py-3 shadow-subtle">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Joining</p>
          <p className="mt-1 font-display text-base font-semibold text-ink">
            {!organization.joining?.directJoiningEnabled
              ? 'Closed'
              : organization.joining?.requireJoinCode
                ? 'Join code required'
                : 'Open to join'}
          </p>
        </div>
        <div className="rounded-panel border border-line bg-surface px-4 py-3 shadow-subtle">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Created</p>
          <p className="mt-1 font-display text-base font-semibold text-ink">
            {new Date(organization.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-panel border border-line bg-surface p-5 shadow-subtle">
          <h2 className="font-display text-base font-semibold text-ink">Details</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-4 border-b border-line pb-2.5">
              <dt className="text-muted">Description</dt>
              <dd className="max-w-xs text-right text-secondary">
                {organization.description || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-line pb-2.5">
              <dt className="text-muted">Owner</dt>
              <dd className="text-secondary">{owner?.user?.name || owner?.userId || '—'}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-line pb-2.5">
              <dt className="text-muted">Visibility</dt>
              <dd className="text-secondary">{organization.visibility || 'PRIVATE'}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-line pb-2.5">
              <dt className="text-muted">Joining</dt>
              <dd className="text-right text-secondary">
                {!organization.joining?.directJoiningEnabled
                  ? 'Closed'
                  : organization.joining?.requireJoinCode
                    ? 'Join code required'
                    : 'Open to join'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Created</dt>
              <dd className="text-secondary">
                {new Date(organization.createdAt).toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </section>

        {can('editOrganization') && (
          <section className="rounded-panel border border-line bg-surface p-5 shadow-subtle">
            <h2 className="font-display text-base font-semibold text-ink">Edit organization</h2>
            <form onSubmit={handleUpdate} className="mt-4 space-y-4">
              <Input
                label="Name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={formError}
              />
              <Textarea
                label="Description"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <Button type="submit" disabled={updateAction.state === 'loading'}>
                {updateAction.state === 'loading' ? 'Saving…' : 'Save changes'}
              </Button>
            </form>
          </section>
        )}
      </div>

      {can('archiveOrganization') && organization.status === 'ACTIVE' && (
        <section className="mt-6 rounded-panel border border-danger/25 bg-surface p-5 shadow-subtle">
          <h2 className="font-display text-base font-semibold text-ink">Archive organization</h2>
          <p className="mt-1 text-sm text-muted">
            Archived organizations cannot be modified or accessed for normal operations.
          </p>
          <div className="mt-4">
            <Button variant="danger" onClick={() => setShowArchive(true)}>
              Archive organization
            </Button>
          </div>
        </section>
      )}

      {showArchive && (
        <ConfirmDialog
          title="Archive organization"
          message={`Archive ${organization.name}? This cannot be undone in this version.`}
          confirmLabel="Archive"
          busy={archiveAction.state === 'loading'}
          onCancel={() => setShowArchive(false)}
          onConfirm={handleArchive}
        />
      )}
    </div>
  );
}

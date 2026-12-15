import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as platformAdminApi from '../services/platformAdminApi';
import { TECHNICIAN_VERIFICATION_STATUSES } from '../config/constants';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import ErrorBanner from '../components/ui/ErrorBanner';
import StatusBanner from '../components/ui/StatusBanner';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';

const STATUS_TONE = {
  PENDING_VERIFICATION: 'warning',
  VERIFIED: 'success',
  SUSPENDED: 'danger',
};

function Stat({ label, value }) {
  return (
    <div className="rounded-panel border border-line bg-surface px-4 py-3.5 shadow-subtle">
      <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-ink">{value ?? 0}</p>
    </div>
  );
}

export default function PlatformAdminPage() {
  const { capabilities } = useAuth();
  const statsAction = useAsyncAction();
  const listAction = useAsyncAction();
  const detailAction = useAsyncAction();
  const verifyAction = useAsyncAction();
  const suspendAction = useAsyncAction();
  const auditAction = useAsyncAction();

  const [stats, setStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('PENDING_VERIFICATION');
  const [technicians, setTechnicians] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [selected, setSelected] = useState(null);
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendError, setSuspendError] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [message, setMessage] = useState('');

  const isPlatformAdmin = Boolean(capabilities?.isPlatformAdmin);

  const loadStats = useCallback(async () => {
    try {
      setStats(await statsAction.run(() => platformAdminApi.stats()));
    } catch {
      // Error is displayed by the action state.
    }
  }, [statsAction]);

  const loadTechnicians = useCallback(
    async (nextPage = 1, status = statusFilter) => {
      try {
        const result = await listAction.run(() =>
          platformAdminApi.listTechnicians({
            verificationStatus: status || undefined,
            page: nextPage,
            limit: 20,
          }),
        );
        setTechnicians(result.items);
        setPage(result.page ?? nextPage);
        setTotalPages(result.totalPages ?? 0);
      } catch {
        // Error is displayed by the action state.
      }
    },
    // listAction.run is stable via useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statusFilter],
  );

  const loadAudit = useCallback(async () => {
    try {
      const result = await auditAction.run(() =>
        platformAdminApi.auditLogs({ page: 1, limit: 20 }),
      );
      setAuditLogs(result.items);
    } catch {
      // Error is displayed by the action state.
    }
  }, [auditAction]);

  useEffect(() => {
    if (!isPlatformAdmin) return;
    loadStats();
    loadTechnicians(1, statusFilter);
    loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlatformAdmin]);

  async function handleFilter(event) {
    const status = event.target.value;
    setStatusFilter(status);
    setPage(1);
    await loadTechnicians(1, status);
  }

  async function openTechnician(technicianId) {
    try {
      setSelected(await detailAction.run(() => platformAdminApi.getTechnician(technicianId)));
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleVerify() {
    if (!verifyTarget) return;
    try {
      const updated = await verifyAction.run(() =>
        platformAdminApi.verifyTechnician(verifyTarget.id),
      );
      setVerifyTarget(null);
      setSelected((current) => (current?.id === updated.id ? updated : current));
      setMessage(`Technician ${updated.user?.name || updated.id} verified.`);
      await Promise.all([loadStats(), loadTechnicians(page, statusFilter), loadAudit()]);
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleSuspend() {
    if (!suspendTarget) return;
    if (suspendReason.trim().length < 3) {
      setSuspendError('Enter a reason with at least 3 characters.');
      return;
    }
    setSuspendError('');
    try {
      const updated = await suspendAction.run(() =>
        platformAdminApi.suspendTechnician(suspendTarget.id, suspendReason.trim()),
      );
      setSuspendTarget(null);
      setSuspendReason('');
      setSelected((current) => (current?.id === updated.id ? updated : current));
      setMessage(`Technician ${updated.user?.name || updated.id} suspended.`);
      await Promise.all([loadStats(), loadTechnicians(page, statusFilter), loadAudit()]);
    } catch {
      // Error is displayed by the action state.
    }
  }

  if (!isPlatformAdmin) {
    return (
      <div className="rounded-panel border border-line bg-surface p-6 shadow-subtle">
        <h1 className="font-display text-lg font-semibold text-ink">
          Platform Super Admin access required
        </h1>
        <p className="mt-2 text-sm text-secondary">
          This area is limited to active Platform Super Admins. Contact your platform administrator
          if you need access.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Platform administration"
        description="Technician verification, suspension and platform activity."
      />

      <StatusBanner>{message}</StatusBanner>
      <ErrorBanner error={statsAction.error} />
      <ErrorBanner error={listAction.error} />
      <ErrorBanner error={detailAction.error} />
      <ErrorBanner error={verifyAction.error} />
      <ErrorBanner error={suspendAction.error} />
      <ErrorBanner error={auditAction.error} />

      {statsAction.state === 'loading' && <Spinner label="Loading platform statistics…" />}
      {stats && (
        <section className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Stat label="Users" value={stats.users?.total} />
          <Stat label="Active organizations" value={stats.organizations?.active} />
          <Stat label="Active platform admins" value={stats.platformAdmins?.active} />
          <Stat label="Pending technicians" value={stats.technicians?.pendingVerification} />
          <Stat label="Verified technicians" value={stats.technicians?.verified} />
          <Stat label="Suspended technicians" value={stats.technicians?.suspended} />
        </section>
      )}

      <section className="mb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-ink">Technicians</h2>
          <label className="flex items-center gap-2 text-sm text-secondary">
            Status
            <select
              aria-label="Technician status filter"
              value={statusFilter}
              onChange={handleFilter}
              className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            >
              <option value="">All</option>
              {TECHNICIAN_VERIFICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        </div>

        {listAction.state === 'loading' && <Spinner label="Loading technicians…" />}
        {listAction.state === 'ready' && technicians.length === 0 && (
          <EmptyState
            title="No technicians found"
            description="There are no profiles with this verification status."
          />
        )}
        {technicians.length > 0 && (
          <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-subtle">
            {technicians.map((technician) => (
              <div
                key={technician.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 transition-colors last:border-b-0 hover:bg-canvas/40"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {technician.user?.name || 'Technician'}
                  </p>
                  <p className="text-xs text-muted">{technician.user?.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS_TONE[technician.verificationStatus] || 'neutral'}>
                    {technician.verificationStatus}
                  </Badge>
                  <Badge tone={technician.availability === 'AVAILABLE' ? 'success' : 'neutral'}>
                    {technician.availability}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openTechnician(technician.id)}
                  >
                    Inspect
                  </Button>
                  {technician.verificationStatus === 'PENDING_VERIFICATION' && (
                    <Button
                      size="sm"
                      disabled={verifyAction.state === 'loading'}
                      onClick={() => setVerifyTarget(technician)}
                    >
                      Verify
                    </Button>
                  )}
                  {['VERIFIED', 'PENDING_VERIFICATION'].includes(technician.verificationStatus) && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={suspendAction.state === 'loading'}
                      onClick={() => {
                        setSuspendTarget(technician);
                        setSuspendReason('');
                        setSuspendError('');
                      }}
                    >
                      Suspend
                    </Button>
                  )}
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
                size="sm"
                disabled={page <= 1 || listAction.state === 'loading'}
                onClick={() => loadTechnicians(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || listAction.state === 'loading'}
                onClick={() => loadTechnicians(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 font-display text-base font-semibold text-ink">Platform audit log</h2>
        {auditAction.state === 'loading' && <Spinner label="Loading audit log…" />}
        {auditAction.state === 'ready' && auditLogs.length === 0 && (
          <p className="text-sm text-muted">No platform activity recorded yet.</p>
        )}
        {auditLogs.length > 0 && (
          <div className="overflow-hidden rounded-panel border border-line bg-surface shadow-subtle">
            {auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap justify-between gap-4 border-b border-line px-5 py-2.5 text-sm last:border-b-0"
              >
                <span className="font-medium text-ink">{entry.action}</span>
                <span className="text-xs text-muted">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <Modal title="Technician profile" onClose={() => setSelected(null)}>
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Name</dt>
              <dd className="text-ink">{selected.user?.name || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Email</dt>
              <dd className="text-secondary">{selected.user?.email || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Status</dt>
              <dd className="text-secondary">{selected.verificationStatus}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Availability</dt>
              <dd className="text-secondary">{selected.availability}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Experience</dt>
              <dd className="text-secondary">{selected.experienceYears} years</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Specializations</dt>
              <dd className="text-right text-secondary">
                {(selected.specializations ?? []).join(', ') || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Service areas</dt>
              <dd className="text-right text-secondary">
                {(selected.serviceAreas ?? []).join(', ') || '—'}
              </dd>
            </div>
          </dl>
          <p className="mt-4 border-t border-line pt-3 text-sm text-secondary">
            {selected.description}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            {selected.verificationStatus === 'PENDING_VERIFICATION' && (
              <Button
                disabled={verifyAction.state === 'loading'}
                onClick={() => setVerifyTarget(selected)}
              >
                Verify
              </Button>
            )}
            {['VERIFIED', 'PENDING_VERIFICATION'].includes(selected.verificationStatus) && (
              <Button
                variant="danger"
                disabled={suspendAction.state === 'loading'}
                onClick={() => {
                  setSuspendTarget(selected);
                  setSelected(null);
                  setSuspendReason('');
                  setSuspendError('');
                }}
              >
                Suspend
              </Button>
            )}
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>
        </Modal>
      )}

      {verifyTarget && (
        <ConfirmDialog
          title="Verify technician"
          message={`Verify ${verifyTarget.user?.name || 'this technician'}? They will become available in the directory if available.`}
          confirmLabel="Verify"
          variant="primary"
          busy={verifyAction.state === 'loading'}
          onCancel={() => setVerifyTarget(null)}
          onConfirm={handleVerify}
        />
      )}

      {suspendTarget && (
        <Modal title="Suspend technician" onClose={() => setSuspendTarget(null)}>
          <ErrorBanner error={suspendAction.error} />
          <p className="text-sm text-secondary">
            Suspending {suspendTarget.user?.name || 'this technician'} removes them from the
            directory.
          </p>
          <div className="mt-4">
            <Input
              label="Reason"
              value={suspendReason}
              onChange={(event) => setSuspendReason(event.target.value)}
              error={suspendError}
            />
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={suspendAction.state === 'loading'}
              onClick={handleSuspend}
            >
              {suspendAction.state === 'loading' ? 'Suspending…' : 'Suspend'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

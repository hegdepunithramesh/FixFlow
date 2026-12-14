import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useOrganization } from '../context/OrganizationContext';
import { usePermissions } from '../hooks/usePermissions';
import { useAuth } from '../context/AuthContext';
import { useAsyncAction } from '../hooks/useAsyncAction';
import * as membershipApi from '../services/membershipApi';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import ErrorBanner from '../components/ui/ErrorBanner';
import ConfirmDialog from '../components/ui/ConfirmDialog';

const ASSIGNABLE_ROLES = ['ADMIN', 'REPORTER'];

export default function MembersPage() {
  const { organizationId } = useParams();
  const { user } = useAuth();
  const { members, role, detailState, error, selectOrganization, setMembers } = useOrganization();
  const { can, canAssignRole } = usePermissions();
  const action = useAsyncAction();
  const [removeTarget, setRemoveTarget] = useState(null);

  useEffect(() => {
    selectOrganization(organizationId);
  }, [organizationId, selectOrganization]);

  const canManage = can('manageMembers');

  async function handleRoleChange(member, nextRole) {
    try {
      const updated = await action.run(() =>
        membershipApi.changeRole(organizationId, member.userId, nextRole),
      );
      setMembers((current) =>
        current.map((item) => (item.userId === member.userId ? updated : item)),
      );
    } catch {
      // Error is displayed by the action state.
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    try {
      const updated = await action.run(() =>
        membershipApi.remove(organizationId, removeTarget.userId),
      );
      setMembers((current) => current.filter((item) => item.userId !== updated.userId));
      setRemoveTarget(null);
    } catch {
      // Error is displayed by the action state.
    }
  }

  if (detailState === 'loading') return <Spinner label="Loading members…" />;
  if (detailState === 'error') {
    return <ErrorBanner error={error} onRetry={() => selectOrganization(organizationId)} />;
  }
  if (detailState === 'forbidden') {
    return (
      <div className="rounded-panel border border-line bg-surface p-6 text-sm text-secondary">
        You do not have access to this organization.
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-ink">Members</h1>
        <p className="mt-1 text-sm text-muted">
          Active members and their organization roles. Your role: {role || '—'}.
        </p>
      </div>

      <ErrorBanner error={action.error} />

      <div className="overflow-hidden rounded-panel border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const isOwner = member.role === 'OWNER';
              const isSelf = String(member.userId) === String(user?.id);
              return (
                <tr key={member.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{member.user?.name || 'Member'}</div>
                    <div className="text-xs text-muted">{member.user?.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isOwner || !canManage || !canAssignRole(member.role) ? (
                      <Badge tone={isOwner ? 'primary' : 'neutral'}>{member.role}</Badge>
                    ) : (
                      <select
                        aria-label={`Role for ${member.user?.email || member.userId}`}
                        value={member.role}
                        onChange={(event) => handleRoleChange(member, event.target.value)}
                        disabled={action.state === 'loading'}
                        className="rounded-control border border-line bg-surface px-2 py-1 text-sm"
                      >
                        {ASSIGNABLE_ROLES.filter(canAssignRole).map((roleOption) => (
                          <option key={roleOption} value={roleOption}>
                            {roleOption}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={member.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {member.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && !isOwner && (role === 'OWNER' || member.role === 'REPORTER') && (
                      <Button
                        variant="danger"
                        disabled={action.state === 'loading'}
                        onClick={() => setRemoveTarget(member)}
                      >
                        {isSelf ? 'Remove me' : 'Remove'}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-muted">
                  No active members found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {removeTarget && (
        <ConfirmDialog
          title="Remove member"
          message={`Remove ${removeTarget.user?.email || 'this member'} from the organization? Their membership will be marked as REMOVED.`}
          confirmLabel="Remove"
          busy={action.state === 'loading'}
          onCancel={() => setRemoveTarget(null)}
          onConfirm={handleRemove}
        />
      )}
    </div>
  );
}

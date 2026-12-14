import { useMemo } from 'react';
import { useOrganization } from '../context/OrganizationContext';

// UI hints only. The backend remains authoritative for every permission.
const PERMISSIONS = {
  viewMembers: ['OWNER', 'ADMIN', 'REPORTER'],
  editOrganization: ['OWNER', 'ADMIN'],
  archiveOrganization: ['OWNER'],
  manageMembers: ['OWNER', 'ADMIN'],
  assignAdmin: ['OWNER'],
  assignReporter: ['OWNER', 'ADMIN'],
  manageJoining: ['OWNER'],
  manageInvitations: ['OWNER'],
  reviewAdminRequests: ['OWNER'],
  transferOwnership: ['OWNER'],
  viewAuditLogs: ['OWNER'],
};

export function usePermissions() {
  const { role } = useOrganization();

  return useMemo(() => {
    const can = (permission) => Boolean(role && (PERMISSIONS[permission] || []).includes(role));
    return {
      role,
      can,
      canAssignRole: (targetRole) => can(targetRole === 'ADMIN' ? 'assignAdmin' : 'assignReporter'),
    };
  }, [role]);
}

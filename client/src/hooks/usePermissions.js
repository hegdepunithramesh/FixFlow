import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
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
  createIssue: ['OWNER', 'ADMIN', 'REPORTER'],
  manageIssues: ['OWNER', 'ADMIN'],
  viewAllIssues: ['OWNER', 'ADMIN'],
  deleteIssue: ['OWNER', 'ADMIN'],
  viewRecycleBin: ['OWNER', 'ADMIN'],
};

export function usePermissions(organizationId) {
  const { role: contextRole } = useOrganization();
  const { capabilities } = useAuth();

  // Capabilities are derived from MongoDB by /api/auth/me and are scoped per
  // organization, so they are the correct source for organization pages.
  const role = useMemo(() => {
    if (organizationId && capabilities?.memberships) {
      const membership = capabilities.memberships.find(
        (item) => String(item.organizationId) === String(organizationId),
      );
      if (membership) return membership.role;
    }
    return contextRole;
  }, [contextRole, capabilities, organizationId]);

  return useMemo(() => {
    const can = (permission) => Boolean(role && (PERMISSIONS[permission] || []).includes(role));
    return {
      role,
      can,
      canAssignRole: (targetRole) => can(targetRole === 'ADMIN' ? 'assignAdmin' : 'assignReporter'),
    };
  }, [role]);
}

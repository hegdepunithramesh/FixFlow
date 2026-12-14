const ROLES = Object.freeze(['OWNER', 'ADMIN', 'REPORTER']);

const ONBOARDING_PATHS = Object.freeze(['OWNER', 'ADMIN', 'REPORTER', 'TECHNICIAN']);

const ISSUE_STATUSES = Object.freeze([
  'OPEN',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED',
]);

const ISSUE_PRIORITIES = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

const ISSUE_CATEGORIES = Object.freeze([
  'ELECTRICAL',
  'PLUMBING',
  'NETWORK',
  'MAINTENANCE',
  'CLEANING',
  'SECURITY',
  'OTHER',
]);

// Backend-enforced status matrix. Reopen (RESOLVED/CLOSED -> IN_PROGRESS) is
// Owner/Admin only for Batch 4.1.
const ISSUE_TRANSITIONS = Object.freeze({
  OPEN: Object.freeze(['ACKNOWLEDGED']),
  ACKNOWLEDGED: Object.freeze(['IN_PROGRESS']),
  IN_PROGRESS: Object.freeze(['ON_HOLD', 'RESOLVED']),
  ON_HOLD: Object.freeze(['IN_PROGRESS']),
  RESOLVED: Object.freeze(['CLOSED', 'IN_PROGRESS']),
  CLOSED: Object.freeze(['IN_PROGRESS']),
});

const ACCOUNT_STATUSES = Object.freeze(['active', 'suspended']);

const ORGANIZATION_STATUSES = Object.freeze(['ACTIVE', 'ARCHIVED']);
const ORGANIZATION_TYPES = Object.freeze(['college', 'company', 'apartment', 'other']);
const ORGANIZATION_VISIBILITIES = Object.freeze(['PUBLIC', 'PRIVATE']);
const MEMBERSHIP_STATUSES = Object.freeze(['ACTIVE', 'REMOVED']);
const INVITATION_STATUSES = Object.freeze([
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'REVOKED',
  'EXPIRED',
]);
const INVITABLE_ROLES = Object.freeze(['ADMIN', 'REPORTER']);
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const PLATFORM_ADMIN_STATUSES = Object.freeze(['ACTIVE', 'REVOKED']);
const ADMIN_JOIN_REQUEST_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);
const TECHNICIAN_SPECIALIZATIONS = Object.freeze([
  'Electrical',
  'Plumbing',
  'Networking',
  'Hardware',
  'IT Support',
  'Civil Maintenance',
  'AC/Refrigeration',
  'General Maintenance',
]);
const TECHNICIAN_VERIFICATION_STATUSES = Object.freeze([
  'PENDING_VERIFICATION',
  'VERIFIED',
  'SUSPENDED',
]);
const TECHNICIAN_AVAILABILITIES = Object.freeze(['AVAILABLE', 'UNAVAILABLE']);

const AUDIT_ACTIONS = Object.freeze([
  'organization.created',
  'organization.updated',
  'organization.archived',
  'organization.joining_updated',
  'organization.join_code_rotated',
  'membership.created',
  'membership.joined',
  'membership.reactivated',
  'membership.role_changed',
  'membership.removed',
  'ownership.transferred',
  'invitation.created',
  'invitation.accepted',
  'invitation.rejected',
  'invitation.revoked',
  'admin_request.created',
  'admin_request.approved',
  'admin_request.rejected',
  'admin_request.cancelled',
]);

const AUDIT_TARGET_TYPES = Object.freeze([
  'Organization',
  'Membership',
  'Invitation',
  'AdminJoinRequest',
]);

const PLATFORM_AUDIT_ACTIONS = Object.freeze([
  'platform_admin.granted',
  'platform_admin.revoked',
  'technician.verified',
  'technician.suspended',
  'technician.reverified',
  'account.suspended',
]);

const PLATFORM_AUDIT_TARGET_TYPES = Object.freeze(['PlatformAdmin', 'TechnicianProfile', 'User']);

const TRANSFER_LOCK_MS = 10 * 1000;

const COOKIE_NAME = 'fixflow_refresh';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_GRACE_WINDOW_MS = 30 * 1000;
const ROTATION_LEASE_MS = 10 * 1000;
const RECOVERY_WINDOW_MS = 10 * 60 * 1000;
const AUTH_RATE_LIMIT_MAX = 10;

const ERROR_CODES = Object.freeze([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'BAD_REQUEST',
  'NOT_READY',
  'ACCOUNT_DISABLED',
  'REFRESH_RACE',
  'REFRESH_IN_PROGRESS',
  'SERVICE_UNAVAILABLE',
  'ORGANIZATION_ARCHIVED',
  'LAST_OWNER',
  'INVITATION_INVALID',
  'JOIN_CODE_INVALID',
  'JOIN_NOT_ALLOWED',
  'INVALID_STATUS_TRANSITION',
  'TECHNICIAN_NOT_ELIGIBLE',
  'INTERNAL',
]);

module.exports = {
  ROLES,
  ONBOARDING_PATHS,
  ISSUE_STATUSES,
  ISSUE_PRIORITIES,
  ISSUE_CATEGORIES,
  ISSUE_TRANSITIONS,
  ACCOUNT_STATUSES,
  ORGANIZATION_STATUSES,
  ORGANIZATION_TYPES,
  ORGANIZATION_VISIBILITIES,
  MEMBERSHIP_STATUSES,
  INVITATION_STATUSES,
  INVITABLE_ROLES,
  INVITATION_TTL_MS,
  PLATFORM_ADMIN_STATUSES,
  ADMIN_JOIN_REQUEST_STATUSES,
  TECHNICIAN_SPECIALIZATIONS,
  TECHNICIAN_VERIFICATION_STATUSES,
  TECHNICIAN_AVAILABILITIES,
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUDIT_TARGET_TYPES,
  TRANSFER_LOCK_MS,
  COOKIE_NAME,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_MS,
  RETENTION_MS,
  REFRESH_GRACE_WINDOW_MS,
  ROTATION_LEASE_MS,
  RECOVERY_WINDOW_MS,
  AUTH_RATE_LIMIT_MAX,
  ERROR_CODES,
};

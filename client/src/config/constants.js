// Mirrors server/src/config/constants.js values used by the UI.
export const ORGANIZATION_TYPES = ['college', 'company', 'apartment', 'other'];

export const ORGANIZATION_VISIBILITIES = ['PUBLIC', 'PRIVATE'];

export const MEMBERSHIP_ROLES = ['OWNER', 'ADMIN', 'REPORTER'];

export const INVITABLE_ROLES = ['ADMIN', 'REPORTER'];

export const TECHNICIAN_SPECIALIZATIONS = [
  'Electrical',
  'Plumbing',
  'Networking',
  'Hardware',
  'IT Support',
  'Civil Maintenance',
  'AC/Refrigeration',
  'General Maintenance',
];

export const TECHNICIAN_VERIFICATION_STATUSES = ['PENDING_VERIFICATION', 'VERIFIED', 'SUSPENDED'];

export const TECHNICIAN_AVAILABILITIES = ['AVAILABLE', 'UNAVAILABLE'];

export const ADMIN_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'REVOKED', 'EXPIRED'];

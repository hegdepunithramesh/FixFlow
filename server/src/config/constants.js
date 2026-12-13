const ROLES = Object.freeze(['Owner', 'Admin', 'Reporter', 'Technician']);

const ISSUE_STATUSES = Object.freeze(['open', 'assigned', 'in_progress', 'resolved']);

const PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent']);

const CATEGORIES = Object.freeze([
  'plumbing',
  'electrical',
  'hvac',
  'structural',
  'security',
  'cleanliness',
  'internet',
  'other',
]);

const ACCOUNT_STATUSES = Object.freeze(['active', 'suspended']);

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
  'INTERNAL',
]);

module.exports = {
  ROLES,
  ISSUE_STATUSES,
  PRIORITIES,
  CATEGORIES,
  ACCOUNT_STATUSES,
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

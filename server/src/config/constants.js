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

const ERROR_CODES = Object.freeze([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'BAD_REQUEST',
  'NOT_READY',
  'INTERNAL',
]);

module.exports = { ROLES, ISSUE_STATUSES, PRIORITIES, CATEGORIES, ERROR_CODES };

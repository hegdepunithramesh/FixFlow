export function normalizeApiError(error) {
  const status = error?.response?.status ?? 0;
  const payload = error?.response?.data?.error;

  if (payload) {
    return {
      status,
      code: payload.code ?? 'API_ERROR',
      message: payload.message ?? 'Request failed',
      details: payload.details,
    };
  }

  return {
    status,
    code: status === 503 ? 'NOT_READY' : 'NETWORK_ERROR',
    message: error?.message || 'Network request failed',
    details: undefined,
  };
}

export function friendlyError(error) {
  const normalized = error?.code ? error : normalizeApiError(error);
  switch (normalized.code) {
    case 'FORBIDDEN':
      return 'You do not have permission to perform this action.';
    case 'NOT_FOUND':
      return 'The requested item no longer exists.';
    case 'CONFLICT':
    case 'LAST_OWNER':
    case 'ORGANIZATION_ARCHIVED':
      return normalized.message;
    case 'NOT_READY':
      return 'FixFlow is starting up. Please try again shortly.';
    case 'INVITATION_INVALID':
      return 'This invitation link is invalid.';
    case 'JOIN_CODE_INVALID':
      return 'That join code is invalid or missing.';
    case 'JOIN_NOT_ALLOWED':
      return 'This organization is not accepting direct joins.';
    case 'SERVICE_UNAVAILABLE':
      return 'The service is temporarily unavailable. Please try again.';
    case 'TECHNICIAN_NOT_ELIGIBLE':
      return 'That technician must be VERIFIED and AVAILABLE before assignment.';
    case 'INVALID_STATUS_TRANSITION':
      return 'That status change is not allowed for this issue.';
    case 'VALIDATION_ERROR':
      return normalized.message;
    default:
      return normalized.message || 'Something went wrong. Please try again.';
  }
}

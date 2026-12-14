const STATUS_TONES = {
  OPEN: 'warning',
  ACKNOWLEDGED: 'primary',
  IN_PROGRESS: 'primary',
  ON_HOLD: 'neutral',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};

const PRIORITY_TONES = {
  LOW: 'neutral',
  MEDIUM: 'primary',
  HIGH: 'warning',
  URGENT: 'danger',
};

export function statusTone(status) {
  return STATUS_TONES[status] || 'neutral';
}

export function priorityTone(priority) {
  return PRIORITY_TONES[priority] || 'neutral';
}

// UI hint only; the backend validates transitions authoritatively.
export const NEXT_STATUSES = {
  OPEN: ['ACKNOWLEDGED'],
  ACKNOWLEDGED: ['IN_PROGRESS'],
  IN_PROGRESS: ['ON_HOLD', 'RESOLVED'],
  ON_HOLD: ['IN_PROGRESS'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: ['IN_PROGRESS'],
};

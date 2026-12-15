import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import ActivityTimeline from './ActivityTimeline';
import { renderWithProviders } from '../test/renderWithProviders';
import * as activityApi from '../services/activityApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return {
        user: { id: 'user-1' },
        capabilities: { memberships: [], isPlatformAdmin: false, technicianProfile: null },
      };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/organizationApi', () => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  archive: vi.fn(),
}));

vi.mock('../services/membershipApi', () => ({
  list: vi.fn(),
  changeRole: vi.fn(),
  remove: vi.fn(),
  transferOwnership: vi.fn(),
}));

vi.mock('../services/activityApi', () => ({
  list: vi.fn(),
  listAssigned: vi.fn(),
}));

function emptyPage(overrides = {}) {
  return { items: [], page: 1, limit: 20, total: 0, totalPages: 0, ...overrides };
}

const actor = { id: 'user-1', name: 'Owner One' };
const statusChange = {
  id: 'status-0',
  type: 'STATUS_CHANGE',
  at: '2026-01-01T10:00:00.000Z',
  actorId: 'user-1',
  actor,
  fromStatus: 'OPEN',
  toStatus: 'ACKNOWLEDGED',
  reason: 'Starting now',
  action: null,
  previousTechnicianId: null,
  previousTechnician: null,
  technicianId: null,
  technician: null,
};
const assignmentChange = {
  id: 'assignment-0',
  type: 'ASSIGNMENT_CHANGE',
  at: '2026-01-01T10:05:00.000Z',
  actorId: 'user-1',
  actor,
  fromStatus: null,
  toStatus: null,
  reason: '',
  action: 'REASSIGNED',
  previousTechnicianId: 'tech-1',
  previousTechnician: { id: 'tech-1', name: 'First Tech' },
  technicianId: 'tech-2',
  technician: { id: 'tech-2', name: 'Second Tech' },
};
const firstAssignment = {
  ...assignmentChange,
  id: 'assignment-1',
  action: 'ASSIGNED',
  previousTechnicianId: null,
  previousTechnician: null,
  technician: { id: 'tech-1', name: 'First Tech' },
};

function renderSection(props = {}) {
  return renderWithProviders(
    <ActivityTimeline organizationId="org-1" issueId="issue-1" {...props} />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  activityApi.list.mockResolvedValue(emptyPage());
  activityApi.listAssigned.mockResolvedValue(emptyPage());
});

describe('ActivityTimeline', () => {
  it('renders status changes with actor, timestamp, previous/new status and reason', async () => {
    activityApi.list.mockResolvedValue(emptyPage({ items: [statusChange], total: 1 }));
    const { container } = renderSection();

    expect(await screen.findByText('Status changed')).toBeVisible();
    expect(screen.getByText(/OPEN → ACKNOWLEDGED/)).toBeVisible();
    expect(screen.getByText(/Starting now/)).toBeVisible();
    expect(screen.getByText(/Owner One/)).toBeVisible();
    expect(container.querySelector('time')).toHaveAttribute('datetime', statusChange.at);
  });

  it('renders assignment changes with previous and new technician', async () => {
    activityApi.list.mockResolvedValue(emptyPage({ items: [assignmentChange], total: 1 }));
    renderSection();

    expect(await screen.findByText('Technician reassigned')).toBeVisible();
    expect(screen.getByText(/First Tech → Second Tech/)).toBeVisible();
    expect(screen.getByText(/Owner One/)).toBeVisible();
    expect(screen.queryByText('Status changed')).not.toBeInTheDocument();
  });

  it('labels a first assignment distinctly from a reassignment', async () => {
    activityApi.list.mockResolvedValue(emptyPage({ items: [firstAssignment], total: 1 }));
    renderSection();

    expect(await screen.findByText('Technician assigned')).toBeVisible();
    expect(screen.getByText(/Unassigned → First Tech/)).toBeVisible();
  });

  it('shows entries in the chronological order returned by the API', async () => {
    activityApi.list.mockResolvedValue(
      emptyPage({ items: [statusChange, assignmentChange], total: 2 }),
    );
    renderSection();
    await screen.findByText('Status changed');

    const entries = screen.getAllByRole('listitem');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toHaveTextContent('Status changed');
    expect(entries[1]).toHaveTextContent('Technician reassigned');
  });

  it('shows a loading state while activity is requested', () => {
    activityApi.list.mockReturnValueOnce(new Promise(() => {}));
    renderSection();
    expect(screen.getByText('Loading activity…')).toBeVisible();
  });

  it('shows an empty state when an issue has no activity', async () => {
    renderSection();
    expect(await screen.findByText('No activity yet')).toBeVisible();
  });

  it('shows a network error with retry', async () => {
    activityApi.list.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Network Error' });
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to connect. Check your connection and try again.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(activityApi.list).toHaveBeenCalledTimes(2));
  });

  it('maps forbidden, missing, expired-session and server errors to friendly messages', async () => {
    activityApi.list.mockRejectedValueOnce({ code: 'FORBIDDEN', message: 'Forbidden' });
    const first = renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to perform this action.',
    );
    first.unmount();

    activityApi.list.mockRejectedValueOnce({ code: 'NOT_FOUND', message: 'Issue not found' });
    const second = renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The requested item no longer exists.',
    );
    second.unmount();

    activityApi.list.mockRejectedValueOnce({ code: 'UNAUTHENTICATED', message: 'Invalid token' });
    const third = renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session has expired. Please sign in again.',
    );
    third.unmount();

    activityApi.list.mockRejectedValueOnce({
      code: 'INTERNAL',
      status: 500,
      message: 'Internal server error',
    });
    renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again.',
    );
  });

  it('loads additional pages on demand', async () => {
    activityApi.list
      .mockResolvedValueOnce(
        emptyPage({ items: [statusChange], page: 1, limit: 1, total: 2, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        emptyPage({ items: [assignmentChange], page: 2, limit: 1, total: 2, totalPages: 2 }),
      );
    renderSection();
    await screen.findByText('Status changed');

    fireEvent.click(screen.getByRole('button', { name: 'Load more activity' }));
    expect(await screen.findByText('Technician reassigned')).toBeVisible();
    expect(activityApi.list).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Load more activity' })).not.toBeInTheDocument();
  });

  it('uses organization-scoped endpoints with validated pagination', async () => {
    renderSection();
    await screen.findByText('No activity yet');
    expect(activityApi.list).toHaveBeenCalledWith('org-1', 'issue-1', { page: 1, limit: 20 });
    expect(activityApi.listAssigned).not.toHaveBeenCalled();
  });

  it('uses technician-scoped endpoints when the scope is technician', async () => {
    renderSection({ scope: 'technician', organizationId: undefined });
    await screen.findByText('No activity yet');
    expect(activityApi.listAssigned).toHaveBeenCalledWith('issue-1', { page: 1, limit: 20 });
    expect(activityApi.list).not.toHaveBeenCalled();
  });
});

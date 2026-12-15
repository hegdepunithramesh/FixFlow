import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import TechnicianIssuesPage from './TechnicianIssuesPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as issueApi from '../services/issueApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return {
        user: { id: 'user-1' },
        capabilities: {
          memberships: [],
          isPlatformAdmin: false,
          technicianProfile: { id: 'tech-1', verificationStatus: 'VERIFIED' },
        },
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

vi.mock('../services/issueApi', () => ({
  list: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  assign: vi.fn(),
  changeStatus: vi.fn(),
  listAssigned: vi.fn(),
  getAssigned: vi.fn(),
  changeAssignedStatus: vi.fn(),
}));

vi.mock('../services/commentApi', () => ({
  MAX_COMMENT_LENGTH: 2000,
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  listAssigned: vi.fn(async () => ({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 })),
  createAssigned: vi.fn(),
  updateAssigned: vi.fn(),
  removeAssigned: vi.fn(),
}));

vi.mock('../services/activityApi', () => ({
  list: vi.fn(),
  listAssigned: vi.fn(async () => ({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 })),
}));

const issue = {
  id: 'issue-1',
  organizationId: 'org-1',
  organization: { id: 'org-1', name: 'Acme' },
  issueNumber: 3,
  title: 'Faulty wiring',
  description: 'A socket in the lab has faulty wiring.',
  category: 'ELECTRICAL',
  priority: 'URGENT',
  status: 'IN_PROGRESS',
  reporterId: 'user-2',
  reporter: { id: 'user-2', name: 'Reporter' },
  location: 'Lab 2',
  dueDate: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  issueApi.listAssigned.mockResolvedValue({
    items: [issue],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  });
  issueApi.getAssigned.mockResolvedValue(issue);
  issueApi.changeAssignedStatus.mockResolvedValue({ ...issue, status: 'RESOLVED' });
});

describe('TechnicianIssuesPage', () => {
  it('lists only issues returned by the assigned-issues API', async () => {
    renderWithProviders(<TechnicianIssuesPage />);
    expect(await screen.findByText(/#3 Faulty wiring/)).toBeVisible();
    expect(screen.getByText(/Acme/)).toBeVisible();
    expect(issueApi.listAssigned).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  it('shows an empty state', async () => {
    issueApi.listAssigned.mockResolvedValueOnce({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    renderWithProviders(<TechnicianIssuesPage />);
    expect(await screen.findByText('No assigned issues')).toBeVisible();
  });

  it('opens assigned issue details', async () => {
    renderWithProviders(<TechnicianIssuesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'View' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    await waitFor(() => expect(issueApi.getAssigned).toHaveBeenCalledWith('issue-1'));
    expect(screen.getByText('A socket in the lab has faulty wiring.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Discussion' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeVisible();
  });

  it('shows list errors with retry', async () => {
    issueApi.listAssigned.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Offline' });
    renderWithProviders(<TechnicianIssuesPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
  });

  it('lets an assigned technician resolve an in-progress issue after confirmation', async () => {
    renderWithProviders(<TechnicianIssuesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark resolved' }));

    expect(await screen.findByText('Mark issue resolved')).toBeVisible();
    expect(issueApi.changeAssignedStatus).not.toHaveBeenCalled();

    const confirmButtons = await screen.findAllByRole('button', { name: 'Mark resolved' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() =>
      expect(issueApi.changeAssignedStatus).toHaveBeenCalledWith('issue-1', 'RESOLVED'),
    );
  });

  it('shows a clear error when the technician transition fails', async () => {
    issueApi.changeAssignedStatus.mockRejectedValueOnce({
      code: 'INVALID_STATUS_TRANSITION',
      message: 'Only an in-progress assigned issue can be marked resolved',
    });
    renderWithProviders(<TechnicianIssuesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark resolved' }));
    const confirmButtons = await screen.findAllByRole('button', { name: 'Mark resolved' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That status change is not allowed for this issue.',
    );
  });
});

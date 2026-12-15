import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import IssueDetailPage from './IssueDetailPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as issueApi from '../services/issueApi';
import * as technicianApi from '../services/technicianApi';

const capabilityRole = { value: 'OWNER' };

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return {
        user: { id: 'user-1' },
        capabilities: {
          memberships: [{ organizationId: 'org-1', role: capabilityRole.value }],
          isPlatformAdmin: false,
          technicianProfile: null,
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
  softDelete: vi.fn(),
  listDeleted: vi.fn(),
  listAssigned: vi.fn(),
  getAssigned: vi.fn(),
}));

vi.mock('../services/technicianApi', () => ({
  directory: vi.fn(),
  getMyProfile: vi.fn(),
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
  requestReverification: vi.fn(),
}));

vi.mock('../services/commentApi', () => ({
  MAX_COMMENT_LENGTH: 2000,
  list: vi.fn(async () => ({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 })),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  listAssigned: vi.fn(),
  createAssigned: vi.fn(),
  updateAssigned: vi.fn(),
  removeAssigned: vi.fn(),
}));

vi.mock('../services/activityApi', () => ({
  list: vi.fn(async () => ({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 })),
  listAssigned: vi.fn(),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/organizations/:organizationId/issues" element={<div>Issues list</div>} />
      <Route path="/organizations/:organizationId/issues/:issueId" element={<IssueDetailPage />} />
    </Routes>,
    { route: '/organizations/org-1/issues/issue-1' },
  );
}

const issue = {
  id: 'issue-1',
  organizationId: 'org-1',
  issueNumber: 7,
  title: 'Leaking tap',
  description: 'The tap leaks continuously and wastes water.',
  category: 'PLUMBING',
  priority: 'HIGH',
  status: 'OPEN',
  reporterId: 'user-2',
  reporter: { id: 'user-2', name: 'Reporter' },
  assignedTechnicianId: null,
  assignedTechnician: null,
  dueDate: null,
  location: 'Kitchen',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  capabilityRole.value = 'OWNER';
  issueApi.get.mockResolvedValue(issue);
  issueApi.update.mockResolvedValue(issue);
  issueApi.assign.mockResolvedValue({ ...issue, assignedTechnicianId: 'tech-1' });
  issueApi.changeStatus.mockResolvedValue({ ...issue, status: 'ACKNOWLEDGED' });
  issueApi.softDelete.mockResolvedValue({
    id: 'issue-1',
    issueNumber: 7,
    deletedAt: new Date().toISOString(),
  });
  technicianApi.directory.mockResolvedValue({
    items: [
      {
        id: 'tech-1',
        userId: 'user-3',
        user: { id: 'user-3', name: 'Ada Tech' },
        availability: 'AVAILABLE',
        specializations: ['Electrical'],
      },
    ],
    page: 1,
    limit: 100,
    total: 1,
    totalPages: 1,
  });
});

describe('IssueDetailPage', () => {
  it('shows issue information and owner management actions', async () => {
    renderPage();
    expect(await screen.findByText(/#7 Leaking tap/)).toBeVisible();
    expect((await screen.findAllByText('Reporter')).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Issue settings' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Assignment' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Status' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Discussion' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeVisible();
  });

  it('allows an Owner to apply a valid status transition', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'ACKNOWLEDGED' }));
    await waitFor(() =>
      expect(issueApi.changeStatus).toHaveBeenCalledWith('org-1', 'issue-1', 'ACKNOWLEDGED', ''),
    );
  });

  it('allows an Owner to assign an eligible technician', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Assignment' });
    fireEvent.change(await screen.findByLabelText('Technician'), {
      target: { value: 'tech-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign / reassign' }));
    await waitFor(() => expect(issueApi.assign).toHaveBeenCalledWith('org-1', 'issue-1', 'tech-1'));
  });

  it('hides management actions from a REPORTER', async () => {
    capabilityRole.value = 'REPORTER';
    renderPage();
    expect(await screen.findByText(/#7 Leaking tap/)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Issue settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Assignment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Status' })).not.toBeInTheDocument();
  });

  it('shows a load error with retry', async () => {
    issueApi.get.mockRejectedValueOnce({ code: 'NOT_FOUND', message: 'Issue not found' });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('requested item no longer exists');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });

  it('displays creation and update timestamps', async () => {
    renderPage();
    await screen.findByText(/#7 Leaking tap/);
    expect((await screen.findAllByText(/Updated/)).length).toBeGreaterThan(0);
  });

  it('confirms reassignment before calling the API', async () => {
    issueApi.get.mockResolvedValueOnce({
      ...issue,
      assignedTechnicianId: 'tech-0',
      assignedTechnician: { id: 'tech-0', name: 'Existing Tech' },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Assignment' });
    fireEvent.change(await screen.findByLabelText('Technician'), {
      target: { value: 'tech-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign / reassign' }));

    expect(await screen.findByText('Reassign issue')).toBeVisible();
    expect(issueApi.assign).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reassign' }));
    await waitFor(() => expect(issueApi.assign).toHaveBeenCalledWith('org-1', 'issue-1', 'tech-1'));
  });

  it('confirms closing an issue before applying the transition', async () => {
    issueApi.get.mockResolvedValueOnce({ ...issue, status: 'RESOLVED' });
    issueApi.changeStatus.mockResolvedValueOnce({ ...issue, status: 'CLOSED' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'CLOSED' }));

    expect(await screen.findByRole('dialog', { name: 'Close issue' })).toBeVisible();
    expect(issueApi.changeStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close issue' }));
    await waitFor(() =>
      expect(issueApi.changeStatus).toHaveBeenCalledWith('org-1', 'issue-1', 'CLOSED', ''),
    );
  });

  it('shows the delete action to an Owner but not to a Reporter', async () => {
    const ownerView = renderPage();
    expect(await screen.findByRole('heading', { name: 'Danger zone' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete issue' })).toBeVisible();
    ownerView.unmount();

    capabilityRole.value = 'REPORTER';
    renderPage();
    await screen.findByText(/#7 Leaking tap/);
    expect(screen.queryByRole('heading', { name: 'Danger zone' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete issue' })).not.toBeInTheDocument();
  });

  it('confirms deletion and navigates away after a successful soft delete', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete issue' }));

    expect(await screen.findByRole('dialog', { name: 'Delete issue' })).toBeVisible();
    expect(issueApi.softDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Move to Recycle Bin' }));
    await waitFor(() => expect(issueApi.softDelete).toHaveBeenCalledWith('org-1', 'issue-1'));
    expect(await screen.findByText('Issues list')).toBeVisible();
  });

  it('shows an error and stays on the issue when deletion fails', async () => {
    issueApi.softDelete.mockRejectedValueOnce({ code: 'FORBIDDEN', message: 'Forbidden' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete issue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move to Recycle Bin' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to perform this action.',
    );
    expect(screen.queryByText('Issues list')).not.toBeInTheDocument();
  });
});

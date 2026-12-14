import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import IssuesPage from './IssuesPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as issueApi from '../services/issueApi';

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

function renderPage(route = '/organizations/org-1/issues') {
  return renderWithProviders(
    <Routes>
      <Route path="/organizations/:organizationId/issues" element={<IssuesPage />} />
      <Route
        path="/organizations/:organizationId/issues/:issueId"
        element={<div>Issue detail</div>}
      />
    </Routes>,
    { route },
  );
}

const issue = {
  id: 'issue-1',
  organizationId: 'org-1',
  issueNumber: 1,
  title: 'Leaking tap',
  description: 'The tap leaks continuously.',
  category: 'PLUMBING',
  priority: 'HIGH',
  status: 'OPEN',
  reporterId: 'user-1',
  reporter: { id: 'user-1', name: 'Owner' },
  assignedTechnicianId: null,
  assignedTechnician: null,
  dueDate: null,
  location: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  capabilityRole.value = 'OWNER';
  issueApi.list.mockResolvedValue({
    items: [issue],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  });
  issueApi.create.mockResolvedValue(issue);
});

describe('IssuesPage', () => {
  it('lists issues with number, category, priority and status', async () => {
    renderPage();
    expect(await screen.findByText(/#1 Leaking tap/)).toBeVisible();
    expect((await screen.findAllByText('PLUMBING')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('HIGH')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('OPEN')).length).toBeGreaterThan(0);
    expect(issueApi.list).toHaveBeenCalledWith('org-1', expect.objectContaining({ page: 1 }));
  });

  it('shows an empty state and error state', async () => {
    issueApi.list.mockResolvedValueOnce({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    renderPage();
    expect(await screen.findByText('No issues yet')).toBeVisible();
  });

  it('surfaces list errors with retry', async () => {
    issueApi.list.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Offline' });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });

  it('creates an issue through the actual contract', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New issue' }));
    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: 'Broken socket' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'The socket in the hallway is broken.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create issue' }));

    await waitFor(() =>
      expect(issueApi.create).toHaveBeenCalledWith('org-1', {
        title: 'Broken socket',
        description: 'The socket in the hallway is broken.',
        category: 'OTHER',
        priority: 'MEDIUM',
      }),
    );
  });

  it('applies search and all supported filters through the API', async () => {
    renderPage();
    await screen.findByText(/#1 Leaking tap/);

    fireEvent.change(screen.getByLabelText('Search number or title'), {
      target: { value: 'leak' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply search' }));
    await waitFor(() =>
      expect(issueApi.list).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ q: 'leak', page: 1, limit: 20 }),
      ),
    );

    fireEvent.change(screen.getByLabelText('Status filter'), {
      target: { value: 'OPEN' },
    });
    fireEvent.change(screen.getByLabelText('Priority filter'), {
      target: { value: 'HIGH' },
    });
    fireEvent.change(screen.getByLabelText('Category filter'), {
      target: { value: 'PLUMBING' },
    });
    fireEvent.change(screen.getByLabelText('Assigned technician filter'), {
      target: { value: 'unassigned' },
    });

    await waitFor(() =>
      expect(issueApi.list).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({
          q: 'leak',
          status: 'OPEN',
          priority: 'HIGH',
          category: 'PLUMBING',
          unassigned: 'true',
        }),
      ),
    );
  });

  it('clears all filters', async () => {
    renderPage('/organizations/org-1/issues?q=leak&status=OPEN');
    await waitFor(() =>
      expect(issueApi.list).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ q: 'leak', status: 'OPEN' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() =>
      expect(issueApi.list).toHaveBeenCalledWith(
        'org-1',
        expect.not.objectContaining({ q: expect.anything(), status: expect.anything() }),
      ),
    );
  });

  it('navigates pages using validated pagination parameters', async () => {
    issueApi.list.mockResolvedValue({
      items: [issue],
      page: 1,
      limit: 20,
      total: 40,
      totalPages: 2,
    });
    renderPage();
    await screen.findByText(/#1 Leaking tap/);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(issueApi.list).toHaveBeenCalledWith('org-1', expect.objectContaining({ page: 2 })),
    );
  });

  it('shows a filter-specific empty state', async () => {
    issueApi.list.mockResolvedValueOnce({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    renderPage('/organizations/org-1/issues?q=nomatch');
    expect(await screen.findByText('No issues match your filters')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeVisible();
  });
});

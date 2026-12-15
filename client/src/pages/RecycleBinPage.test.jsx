import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import RecycleBinPage from './RecycleBinPage';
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
  softDelete: vi.fn(),
  listDeleted: vi.fn(),
  restore: vi.fn(),
  permanentDelete: vi.fn(),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/organizations/:organizationId/recycle-bin" element={<RecycleBinPage />} />
    </Routes>,
    { route: '/organizations/org-1/recycle-bin' },
  );
}

const deletedAt = '2026-01-05T10:30:00.000Z';
const deletedIssue = {
  id: 'issue-1',
  organizationId: 'org-1',
  issueNumber: 7,
  title: 'Leaking tap',
  deletedAt,
  deletedBy: 'user-1',
  deletedByUser: { id: 'user-1', name: 'Owner One' },
};

function deletedPage(overrides = {}) {
  return {
    items: [],
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  capabilityRole.value = 'OWNER';
  issueApi.listDeleted.mockResolvedValue(deletedPage());
});

describe('RecycleBinPage', () => {
  it('renders deleted issues with number, title, date and deleted-by name', async () => {
    issueApi.listDeleted.mockResolvedValue(deletedPage({ items: [deletedIssue], total: 1 }));
    renderPage();

    expect(await screen.findByText(/#7 Leaking tap/)).toBeVisible();
    expect(screen.getByText(new Date(deletedAt).toLocaleString())).toBeVisible();
    expect(screen.getByText('Owner One')).toBeVisible();
    expect(issueApi.listDeleted).toHaveBeenCalledWith('org-1', { page: 1, limit: 20 });
  });

  it('shows a loading state while the Recycle Bin is requested', async () => {
    issueApi.listDeleted.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    expect(await screen.findByText('Loading Recycle Bin…')).toBeVisible();
  });

  it('shows an empty state when no issues have been deleted', async () => {
    renderPage();
    expect(await screen.findByText('Recycle Bin is empty')).toBeVisible();
  });

  it('shows an error with retry', async () => {
    issueApi.listDeleted.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Offline' });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(issueApi.listDeleted).toHaveBeenCalledTimes(2));
  });

  it('paginates deleted issues', async () => {
    issueApi.listDeleted
      .mockResolvedValueOnce(deletedPage({ items: [deletedIssue], total: 2, totalPages: 2 }))
      .mockResolvedValueOnce(
        deletedPage({
          items: [{ ...deletedIssue, id: 'issue-2', issueNumber: 8, title: 'Broken socket' }],
          page: 2,
          total: 2,
          totalPages: 2,
        }),
      );
    renderPage();
    await screen.findByText(/#7 Leaking tap/);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/#8 Broken socket/)).toBeVisible();
    expect(issueApi.listDeleted).toHaveBeenLastCalledWith('org-1', { page: 2, limit: 20 });
  });

  it('restores a deleted issue and removes it from the list', async () => {
    issueApi.listDeleted.mockResolvedValue(deletedPage({ items: [deletedIssue], total: 1 }));
    issueApi.restore.mockResolvedValue({ ...deletedIssue, deletedAt: null, deletedBy: null });
    renderPage();
    await screen.findByText(/#7 Leaking tap/);

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => expect(issueApi.restore).toHaveBeenCalledWith('org-1', 'issue-1'));
    expect(await screen.findByRole('status')).toHaveTextContent('was restored');
    await waitFor(() => expect(screen.queryByText(/#7 Leaking tap/)).not.toBeInTheDocument());
    expect(screen.getByText('Recycle Bin is empty')).toBeVisible();
  });

  it('requires confirmation before permanently deleting an issue', async () => {
    issueApi.listDeleted.mockResolvedValue(deletedPage({ items: [deletedIssue], total: 1 }));
    issueApi.permanentDelete.mockResolvedValue({
      id: 'issue-1',
      issueNumber: 7,
      title: 'Leaking tap',
    });
    renderPage();
    await screen.findByText(/#7 Leaking tap/);

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete permanently' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeVisible();
    expect(issueApi.permanentDelete).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(issueApi.permanentDelete).toHaveBeenCalledWith('org-1', 'issue-1'));
    expect(await screen.findByRole('status')).toHaveTextContent('permanently deleted');
  });

  it('shows an error and keeps the issue listed when restore fails', async () => {
    issueApi.listDeleted.mockResolvedValue(deletedPage({ items: [deletedIssue], total: 1 }));
    issueApi.restore.mockRejectedValue({ code: 'FORBIDDEN', message: 'Forbidden' });
    renderPage();
    await screen.findByText(/#7 Leaking tap/);

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to perform this action.',
    );
    expect(screen.getByText(/#7 Leaking tap/)).toBeVisible();
  });

  it('moves to the previous page after permanently deleting the last row of a page', async () => {
    const secondPageIssue = {
      ...deletedIssue,
      id: 'issue-2',
      issueNumber: 8,
      title: 'Broken socket',
    };
    let secondIssueGone = false;
    issueApi.listDeleted.mockImplementation(async (_organizationId, { page }) => {
      if (page === 2 && !secondIssueGone) {
        return deletedPage({ items: [secondPageIssue], page: 2, total: 2, totalPages: 2 });
      }
      return deletedPage({
        items: [deletedIssue],
        page: 1,
        total: secondIssueGone ? 1 : 2,
        totalPages: secondIssueGone ? 1 : 2,
      });
    });
    issueApi.permanentDelete.mockImplementation(async () => {
      secondIssueGone = true;
      return { id: 'issue-2' };
    });
    renderPage();
    await screen.findByText(/#7 Leaking tap/);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText(/#8 Broken socket/);

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete permanently' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    expect(await screen.findByText(/#7 Leaking tap/)).toBeVisible();
    expect(issueApi.listDeleted).toHaveBeenLastCalledWith('org-1', { page: 1, limit: 20 });
  });

  it('hides the Recycle Bin from reporters without calling the API', async () => {
    capabilityRole.value = 'REPORTER';
    renderPage();

    expect(await screen.findByText('Not available')).toBeVisible();
    expect(issueApi.listDeleted).not.toHaveBeenCalled();
  });
});

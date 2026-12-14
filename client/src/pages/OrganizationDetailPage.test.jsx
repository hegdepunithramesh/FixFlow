import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import OrganizationDetailPage from './OrganizationDetailPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as organizationApi from '../services/organizationApi';
import * as membershipApi from '../services/membershipApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return { user: { id: 'user-1', email: 'user@example.com' } };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/organizationApi', () => ({
  list: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  update: vi.fn(),
  archive: vi.fn(),
}));

vi.mock('../services/membershipApi', () => ({
  list: vi.fn(),
  changeRole: vi.fn(),
  remove: vi.fn(),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/organizations/:organizationId" element={<OrganizationDetailPage />} />
    </Routes>,
    { route: '/organizations/org-1' },
  );
}

function memberWithRole(role) {
  return {
    id: `membership-${role}`,
    organizationId: 'org-1',
    userId: 'user-1',
    role,
    status: 'ACTIVE',
    user: { id: 'user-1', name: 'Test User', email: 'user@example.com' },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  organizationApi.get.mockResolvedValue({
    id: 'org-1',
    name: 'Acme',
    slug: 'acme-1',
    description: 'Main org',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  });
  organizationApi.update.mockImplementation(async (_id, payload) => ({
    id: 'org-1',
    name: payload.name,
    slug: 'acme-1',
    description: payload.description,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  }));
  organizationApi.archive.mockResolvedValue({
    id: 'org-1',
    name: 'Acme',
    slug: 'acme-1',
    description: 'Main org',
    status: 'ARCHIVED',
    createdAt: new Date().toISOString(),
  });
  membershipApi.list.mockResolvedValue({
    items: [memberWithRole('OWNER')],
    page: 1,
    limit: 100,
    total: 1,
    totalPages: 1,
  });
});

describe('OrganizationDetailPage', () => {
  it('shows edit and archive actions to an OWNER', async () => {
    renderPage();

    expect(await screen.findByText('Acme')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Edit organization' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Archive organization' })).toBeVisible();
    expect(screen.getByText('OWNER')).toBeVisible();
  });

  it('hides management actions from a REPORTER', async () => {
    membershipApi.list.mockResolvedValue({
      items: [memberWithRole('REPORTER')],
      page: 1,
      limit: 100,
      total: 1,
      totalPages: 1,
    });

    renderPage();

    expect(await screen.findByText('Acme')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Edit organization' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive organization' })).not.toBeInTheDocument();
  });

  it('saves organization edits', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Edit organization' });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Acme Updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(organizationApi.update).toHaveBeenCalledWith('org-1', {
        name: 'Acme Updated',
        description: 'Main org',
      }),
    );
  });

  it('archives after confirmation', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Archive organization' });

    fireEvent.click(screen.getByRole('button', { name: 'Archive organization' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));

    await waitFor(() => expect(organizationApi.archive).toHaveBeenCalledWith('org-1'));
  });
});

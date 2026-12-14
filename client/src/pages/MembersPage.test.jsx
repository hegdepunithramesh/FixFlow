import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import MembersPage from './MembersPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as membershipApi from '../services/membershipApi';
import * as organizationApi from '../services/organizationApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return { user: { id: 'user-1', email: 'owner@example.com' } };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/membershipApi', () => ({
  list: vi.fn(),
  changeRole: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('../services/organizationApi', () => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  archive: vi.fn(),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/organizations/:organizationId/members" element={<MembersPage />} />
    </Routes>,
    { route: '/organizations/org-1/members' },
  );
}

function member(role, userId, email) {
  return {
    id: `membership-${userId}`,
    organizationId: 'org-1',
    userId,
    role,
    status: 'ACTIVE',
    user: { id: userId, name: email.split('@')[0], email },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  organizationApi.get.mockResolvedValue({
    id: 'org-1',
    name: 'Acme',
    slug: 'acme-1',
    description: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  });
  membershipApi.list.mockResolvedValue({
    items: [
      member('OWNER', 'user-1', 'owner@example.com'),
      member('ADMIN', 'user-2', 'admin@example.com'),
    ],
    page: 1,
    limit: 100,
    total: 2,
    totalPages: 1,
  });
  membershipApi.changeRole.mockImplementation(async (_org, _userId, role) => ({
    id: 'membership-user-2',
    organizationId: 'org-1',
    userId: 'user-2',
    role,
    status: 'ACTIVE',
    user: { id: 'user-2', name: 'admin', email: 'admin@example.com' },
  }));
  membershipApi.remove.mockImplementation(async (_org, userId) => ({
    id: `removed-${userId}`,
    organizationId: 'org-1',
    userId,
    role: 'ADMIN',
    status: 'REMOVED',
    user: { id: userId, name: 'admin', email: 'admin@example.com' },
  }));
});

describe('MembersPage', () => {
  it('lists active members with roles', async () => {
    renderPage();

    expect(await screen.findByText('owner@example.com')).toBeVisible();
    expect(screen.getByText('admin@example.com')).toBeVisible();
    expect(screen.getByText('OWNER')).toBeVisible();
    expect(screen.getByText('ADMIN')).toBeVisible();
  });

  it('allows an OWNER to change an eligible member role', async () => {
    renderPage();
    const select = await screen.findByLabelText('Role for admin@example.com');

    fireEvent.change(select, { target: { value: 'REPORTER' } });

    await waitFor(() =>
      expect(membershipApi.changeRole).toHaveBeenCalledWith('org-1', 'user-2', 'REPORTER'),
    );
  });

  it('allows an OWNER to soft-remove a non-owner member', async () => {
    renderPage();
    await screen.findByText('admin@example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    const confirmButtons = await screen.findAllByRole('button', { name: 'Remove' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(membershipApi.remove).toHaveBeenCalledWith('org-1', 'user-2'));
  });

  it('hides management controls from non-managers', async () => {
    membershipApi.list.mockResolvedValue({
      items: [member('REPORTER', 'user-1', 'owner@example.com')],
      page: 1,
      limit: 100,
      total: 1,
      totalPages: 1,
    });

    renderPage();

    expect(await screen.findByText('owner@example.com')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Role for owner@example.com')).not.toBeInTheDocument();
  });
});

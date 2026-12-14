import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import DiscoverPage from './DiscoverPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as organizationApi from '../services/organizationApi';
import * as membershipApi from '../services/membershipApi';
import * as adminJoinRequestApi from '../services/adminJoinRequestApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return {
        user: { id: 'user-1', email: 'user@example.com' },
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
  discover: vi.fn(),
  get: vi.fn(),
  join: vi.fn(),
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

vi.mock('../services/adminJoinRequestApi', () => ({
  listMine: vi.fn(),
  create: vi.fn(),
  cancel: vi.fn(),
  listForOrganization: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
}));

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/discover" element={<DiscoverPage />} />
      <Route path="/organizations/:organizationId" element={<div>Organization detail</div>} />
    </Routes>,
    { route: '/discover' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  organizationApi.discover.mockResolvedValue({
    items: [
      {
        id: 'org-1',
        name: 'Acme College',
        type: 'college',
        city: 'Austin',
        state: 'TX',
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: true },
      },
    ],
    page: 1,
    limit: 50,
    total: 1,
    totalPages: 1,
  });
  organizationApi.list.mockResolvedValue({
    items: [],
    page: 1,
    limit: 100,
    total: 0,
    totalPages: 0,
  });
  organizationApi.get.mockResolvedValue({
    id: 'org-1',
    name: 'Acme College',
    slug: 'acme-1',
    status: 'ACTIVE',
    visibility: 'PUBLIC',
    joining: { directJoiningEnabled: true, requireJoinCode: true },
  });
  membershipApi.list.mockResolvedValue({ items: [], page: 1, limit: 100, total: 0, totalPages: 0 });
  adminJoinRequestApi.listMine.mockResolvedValue({
    items: [],
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  });
  organizationApi.join.mockResolvedValue({
    organization: { id: 'org-1' },
    membership: { role: 'REPORTER' },
  });
  adminJoinRequestApi.create.mockResolvedValue({ request: { id: 'req-1', status: 'PENDING' } });
});

describe('DiscoverPage', () => {
  it('lists only organizations returned by public discovery', async () => {
    renderPage();
    expect(await screen.findByText('Acme College')).toBeVisible();
    expect(screen.getByText('Join code required')).toBeVisible();
    expect(organizationApi.discover).toHaveBeenCalled();
  });

  it('joins with a join code and selects the new organization', async () => {
    renderPage();
    expect(await screen.findByText('Acme College')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    fireEvent.change(await screen.findByLabelText('Join code'), {
      target: { value: 'VALID123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join organization' }));

    await waitFor(() =>
      expect(organizationApi.join).toHaveBeenCalledWith('org-1', { joinCode: 'VALID123' }),
    );
    expect(await screen.findByText('Organization detail')).toBeVisible();
  });

  it('submits an Admin access request', async () => {
    renderPage();
    expect(await screen.findByText('Acme College')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Request Admin' }));
    fireEvent.change(await screen.findByLabelText('Reason (optional)'), {
      target: { value: 'Facilities lead' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() =>
      expect(adminJoinRequestApi.create).toHaveBeenCalledWith('org-1', {
        reason: 'Facilities lead',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText('Reason (optional)')).not.toBeInTheDocument(),
    );
  });
});

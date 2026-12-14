import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import OrganizationsPage from './OrganizationsPage';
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
      <Route path="/organizations" element={<OrganizationsPage />} />
      <Route path="/organizations/:organizationId" element={<div>Organization detail</div>} />
    </Routes>,
    { route: '/organizations' },
  );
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
    items: [],
    page: 1,
    limit: 100,
    total: 0,
    totalPages: 0,
  });
  organizationApi.list.mockResolvedValue({
    items: [],
    page: 1,
    limit: 100,
    total: 0,
    totalPages: 0,
  });
});

describe('OrganizationsPage', () => {
  it('shows an empty state when there are no organizations', async () => {
    renderPage();

    expect(await screen.findByText('No organizations yet')).toBeVisible();
    expect(organizationApi.list).toHaveBeenCalled();
  });

  it('lists organizations returned by the API', async () => {
    organizationApi.list.mockResolvedValue({
      items: [{ id: 'org-1', name: 'Acme', slug: 'acme-1', status: 'ACTIVE' }],
      page: 1,
      limit: 100,
      total: 1,
      totalPages: 1,
    });

    renderPage();

    expect(await screen.findByText('Acme')).toBeVisible();
    expect(screen.getByText('acme-1')).toBeVisible();
  });

  it('creates an organization and shows validation feedback', async () => {
    renderPage();
    await screen.findByText('No organizations yet');

    fireEvent.click(
      screen.getAllByRole('button', { name: /new organization|create organization/i })[0],
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'A' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '1 Main St' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Austin' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'TX' } });
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '78701' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('Enter a name with at least 2 characters.')).toBeVisible();

    organizationApi.create.mockResolvedValue({
      organization: { id: 'org-2', name: 'New Org', slug: 'new-org-1', status: 'ACTIVE' },
      membership: { id: 'm-1', role: 'OWNER' },
    });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New Org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(organizationApi.create).toHaveBeenCalledWith({
        name: 'New Org',
        type: 'other',
        description: '',
        address: '1 Main St',
        city: 'Austin',
        state: 'TX',
        pinCode: '78701',
        visibility: 'PRIVATE',
        joining: { directJoiningEnabled: false, requireJoinCode: false },
      }),
    );
  });

  it('renders an API error with retry', async () => {
    organizationApi.list.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Offline' });

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});

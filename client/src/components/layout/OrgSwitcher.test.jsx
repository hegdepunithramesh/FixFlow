import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';

import OrgSwitcher from './OrgSwitcher';
import { renderWithProviders } from '../../test/renderWithProviders';
import { useOrganization } from '../../context/OrganizationContext';
import * as organizationApi from '../../services/organizationApi';
import * as membershipApi from '../../services/membershipApi';

vi.mock('../../services/authApi', async () => {
  const { setAccessToken } = await import('../../auth/tokenStore');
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

vi.mock('../../services/organizationApi', () => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  archive: vi.fn(),
}));

vi.mock('../../services/membershipApi', () => ({
  list: vi.fn(),
  changeRole: vi.fn(),
  remove: vi.fn(),
}));

function Loader() {
  const { loadOrganizations } = useOrganization();
  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  organizationApi.list.mockResolvedValue({
    items: [
      { id: 'org-1', name: 'Org One', slug: 'org-one', status: 'ACTIVE' },
      { id: 'org-2', name: 'Org Two', slug: 'org-two', status: 'ACTIVE' },
    ],
    page: 1,
    limit: 100,
    total: 2,
    totalPages: 1,
  });
  organizationApi.get.mockImplementation(async (id) => ({
    id,
    name: id === 'org-1' ? 'Org One' : 'Org Two',
    slug: id,
    description: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  }));
  membershipApi.list.mockResolvedValue({
    items: [
      {
        id: 'membership-1',
        organizationId: 'org-1',
        userId: 'user-1',
        role: 'OWNER',
        status: 'ACTIVE',
        user: { id: 'user-1', name: 'User', email: 'user@example.com' },
      },
    ],
    page: 1,
    limit: 100,
    total: 1,
    totalPages: 1,
  });
});

describe('OrgSwitcher', () => {
  it('lists organizations and loads the selected organization', async () => {
    renderWithProviders(
      <>
        <Loader />
        <OrgSwitcher />
      </>,
    );

    const select = await screen.findByLabelText('Organization switcher');
    await waitFor(() => expect(select).toHaveTextContent('Org One'));
    expect(select).toHaveTextContent('Org Two');

    fireEvent.change(select, { target: { value: 'org-1' } });

    await waitFor(() => expect(organizationApi.get).toHaveBeenCalledWith('org-1'));
    expect(membershipApi.list).toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import TechnicianDirectoryPage from './TechnicianDirectoryPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as technicianApi from '../services/technicianApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return { user: { id: 'user-1' }, capabilities: { memberships: [] } };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/technicianApi', () => ({
  directory: vi.fn(),
  getMyProfile: vi.fn(),
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
  requestReverification: vi.fn(),
}));

const item = {
  id: 'p1',
  userId: 'user-2',
  user: { id: 'user-2', name: 'Ada Tech' },
  specializations: ['Electrical'],
  skills: ['Wiring'],
  experienceYears: 7,
  description: 'Verified electrician.',
  currentLocation: { city: 'Austin', state: 'TX' },
  serviceAreas: ['Central'],
  availability: 'AVAILABLE',
};

beforeEach(() => {
  vi.clearAllMocks();
  technicianApi.directory.mockResolvedValue({
    items: [item],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  });
});

describe('TechnicianDirectoryPage', () => {
  it('renders only technicians returned by the verified/available directory', async () => {
    renderWithProviders(<TechnicianDirectoryPage />);
    expect(await screen.findByText('Ada Tech')).toBeVisible();
    expect(screen.getByText('Verified electrician.')).toBeVisible();
    expect(technicianApi.directory).toHaveBeenCalled();
  });

  it('applies supported filters', async () => {
    renderWithProviders(<TechnicianDirectoryPage />);
    await screen.findByText('Ada Tech');

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'wiring' } });
    fireEvent.change(screen.getByLabelText('Specialization'), {
      target: { value: 'Electrical' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() =>
      expect(technicianApi.directory).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'wiring', specialization: 'Electrical', page: 1 }),
      ),
    );
  });

  it('shows an empty state when the directory returns no profiles', async () => {
    technicianApi.directory.mockResolvedValue({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    renderWithProviders(<TechnicianDirectoryPage />);
    expect(await screen.findByText('No technicians found')).toBeVisible();
  });
});

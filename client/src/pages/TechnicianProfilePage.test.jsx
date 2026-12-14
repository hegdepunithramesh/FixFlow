import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import TechnicianProfilePage from './TechnicianProfilePage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as technicianApi from '../services/technicianApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return { user: { id: 'user-1' }, capabilities: { technicianProfile: { id: 'p1' } } };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/technicianApi', () => ({
  getMyProfile: vi.fn(),
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
  requestReverification: vi.fn(),
  directory: vi.fn(),
}));

const profile = (overrides = {}) => ({
  id: 'p1',
  userId: 'user-1',
  specializations: ['Electrical'],
  skills: ['HVAC'],
  experienceYears: 5,
  description: 'Experienced electrician with HVAC work.',
  currentLocation: { city: 'Austin', state: 'TX', pinCode: '78701' },
  serviceAreas: ['Central Austin'],
  availability: 'AVAILABLE',
  verificationStatus: 'PENDING_VERIFICATION',
  verifiedAt: null,
  suspendedAt: null,
  suspensionReason: '',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  technicianApi.getMyProfile.mockResolvedValue(profile());
  technicianApi.createProfile.mockResolvedValue(profile());
  technicianApi.updateProfile.mockResolvedValue(profile({ availability: 'UNAVAILABLE' }));
  technicianApi.requestReverification.mockResolvedValue(
    profile({ verificationStatus: 'PENDING_VERIFICATION' }),
  );
});

describe('TechnicianProfilePage', () => {
  it('shows verification status and read-only verification metadata', async () => {
    renderWithProviders(<TechnicianProfilePage />);
    expect(await screen.findByText('PENDING_VERIFICATION')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeVisible();
    expect(technicianApi.createProfile).not.toHaveBeenCalled();
  });

  it('lets a suspended technician request re-verification', async () => {
    technicianApi.getMyProfile.mockResolvedValue(
      profile({ verificationStatus: 'SUSPENDED', suspensionReason: 'Quality review' }),
    );
    renderWithProviders(<TechnicianProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Request re-verification' }));
    await waitFor(() => expect(technicianApi.requestReverification).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Re-verification requested/)).toBeVisible();
  });

  it('edits the profile without exposing verification fields', async () => {
    renderWithProviders(<TechnicianProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));
    fireEvent.change(await screen.findByLabelText('Availability'), {
      target: { value: 'UNAVAILABLE' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(technicianApi.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          availability: 'UNAVAILABLE',
          specializations: ['Electrical'],
          currentLocation: { city: 'Austin', state: 'TX', pinCode: '78701' },
        }),
      ),
    );
    expect(technicianApi.updateProfile.mock.calls[0][0]).not.toHaveProperty('verificationStatus');
  });

  it('creates a profile when none exists', async () => {
    technicianApi.getMyProfile.mockRejectedValueOnce({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Technician profile not found',
    });
    renderWithProviders(<TechnicianProfilePage />);
    expect(await screen.findByRole('button', { name: 'Create profile' })).toBeVisible();

    fireEvent.click(screen.getByLabelText('Electrical'));
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Many years working on electrical systems.' },
    });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Austin' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'TX' } });
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '78701' } });
    fireEvent.change(screen.getByLabelText('Service areas (comma separated)'), {
      target: { value: 'Central, North' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));

    await waitFor(() =>
      expect(technicianApi.createProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          specializations: ['Electrical'],
          serviceAreas: ['Central', 'North'],
          currentLocation: { city: 'Austin', state: 'TX', pinCode: '78701' },
        }),
      ),
    );
  });
});

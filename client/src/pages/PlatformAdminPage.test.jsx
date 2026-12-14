import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import PlatformAdminPage from './PlatformAdminPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as authApi from '../services/authApi';
import * as platformAdminApi from '../services/platformAdminApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return { user: { id: 'user-1' }, capabilities: { isPlatformAdmin: true } };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/platformAdminApi', () => ({
  stats: vi.fn(),
  listTechnicians: vi.fn(),
  getTechnician: vi.fn(),
  verifyTechnician: vi.fn(),
  suspendTechnician: vi.fn(),
  auditLogs: vi.fn(),
}));

const technician = {
  id: 'p1',
  userId: 'user-2',
  verificationStatus: 'PENDING_VERIFICATION',
  availability: 'AVAILABLE',
  specializations: ['Electrical'],
  serviceAreas: ['Central'],
  experienceYears: 4,
  description: 'Electrician.',
  verifiedAt: null,
  suspendedAt: null,
  user: { id: 'user-2', name: 'Ada Tech', email: 'ada@example.com', status: 'active' },
};

beforeEach(() => {
  vi.clearAllMocks();
  authApi.restoreSession.mockImplementation(async () => {
    const { setAccessToken } = await import('../auth/tokenStore');
    setAccessToken('token');
    return { user: { id: 'user-1' }, capabilities: { isPlatformAdmin: true } };
  });
  platformAdminApi.stats.mockResolvedValue({
    users: { total: 12 },
    organizations: { active: 3 },
    platformAdmins: { active: 1 },
    technicians: { pendingVerification: 1, verified: 4, suspended: 0 },
  });
  platformAdminApi.listTechnicians.mockResolvedValue({
    items: [technician],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  });
  platformAdminApi.getTechnician.mockResolvedValue(technician);
  platformAdminApi.verifyTechnician.mockResolvedValue({
    ...technician,
    verificationStatus: 'VERIFIED',
  });
  platformAdminApi.suspendTechnician.mockResolvedValue({
    ...technician,
    verificationStatus: 'SUSPENDED',
  });
  platformAdminApi.auditLogs.mockResolvedValue({
    items: [{ id: 'log-1', action: 'technician.verified', createdAt: new Date().toISOString() }],
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  });
});

describe('PlatformAdminPage', () => {
  it('shows platform statistics and pending technicians', async () => {
    renderWithProviders(<PlatformAdminPage />);
    expect(await screen.findByText('Pending technicians')).toBeVisible();
    expect((await screen.findAllByText('PENDING_VERIFICATION')).length).toBeGreaterThan(0);
    expect(platformAdminApi.stats).toHaveBeenCalledTimes(1);
  });

  it('verifies a technician after confirmation', async () => {
    renderWithProviders(<PlatformAdminPage />);
    const verifyButtons = await screen.findAllByRole('button', { name: 'Verify' });
    fireEvent.click(verifyButtons[0]);
    const confirmButtons = await screen.findAllByRole('button', { name: 'Verify' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(platformAdminApi.verifyTechnician).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText(/verified\.$/)).toBeVisible();
  });

  it('requires a reason when suspending a technician', async () => {
    renderWithProviders(<PlatformAdminPage />);
    const suspendButtons = await screen.findAllByRole('button', { name: 'Suspend' });
    fireEvent.click(suspendButtons[0]);
    fireEvent.change(await screen.findByLabelText('Reason'), {
      target: { value: 'Quality review' },
    });
    const confirmButtons = await screen.findAllByRole('button', { name: 'Suspend' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() =>
      expect(platformAdminApi.suspendTechnician).toHaveBeenCalledWith('p1', 'Quality review'),
    );
  });

  it('denies access without active PlatformAdmin capability', async () => {
    authApi.restoreSession.mockResolvedValueOnce({
      user: { id: 'user-1' },
      capabilities: { isPlatformAdmin: false },
    });
    renderWithProviders(<PlatformAdminPage />);
    expect(await screen.findByText('Platform Super Admin access required')).toBeVisible();
    expect(platformAdminApi.stats).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import InvitationPage from './InvitationPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as invitationApi from '../services/invitationApi';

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

vi.mock('../services/invitationApi', () => ({
  accept: vi.fn(),
  reject: vi.fn(),
  create: vi.fn(),
  list: vi.fn(),
  revoke: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  invitationApi.accept.mockResolvedValue({
    organizationId: 'org-1',
    membership: { role: 'REPORTER' },
  });
  invitationApi.reject.mockResolvedValue({ id: 'inv-1', status: 'REJECTED' });
});

describe('InvitationPage', () => {
  it('accepts an invitation with a pasted token', async () => {
    renderWithProviders(<InvitationPage />);
    fireEvent.change(screen.getByLabelText('Invitation token'), {
      target: { value: 'invitation-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));

    await waitFor(() => expect(invitationApi.accept).toHaveBeenCalledWith('invitation-token'));
    expect(await screen.findByText(/Joined org-1 as REPORTER/)).toBeVisible();
    expect(invitationApi.reject).not.toHaveBeenCalled();
  });

  it('rejects an invitation and shows server errors', async () => {
    invitationApi.reject.mockRejectedValueOnce({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Invitation email does not match authenticated user',
    });
    renderWithProviders(<InvitationPage />);
    fireEvent.change(screen.getByLabelText('Invitation token'), {
      target: { value: 'invitation-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reject invitation' }));

    await waitFor(() => expect(invitationApi.reject).toHaveBeenCalledWith('invitation-token'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/permission/i);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AuthProvider, useAuth } from './AuthContext';
import * as authApi from '../services/authApi';
import { clearAccessToken, setAccessToken } from '../auth/tokenStore';

vi.mock('../services/authApi', () => ({
  restoreSession: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

const user = { id: 'user-1', email: 'user@example.com' };

function Probe() {
  const { user: current, status, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="auth">{String(isAuthenticated)}</span>
      <span data-testid="user">{current?.email || 'none'}</span>
      <button type="button" onClick={() => login({ email: 'a@b.com', password: 'Password123!' })}>
        Sign in
      </button>
      <button type="button" onClick={() => logout()}>
        Sign out
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  clearAccessToken();
  authApi.restoreSession.mockImplementation(async () => {
    setAccessToken('token');
    return { user };
  });
  authApi.login.mockImplementation(async () => {
    setAccessToken('token');
    return { user };
  });
  authApi.register.mockImplementation(async () => ({ user }));
  authApi.logout.mockImplementation(async () => clearAccessToken());
});

describe('AuthContext', () => {
  it('restores a session from the refresh cookie', async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(authApi.restoreSession).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('user')).toHaveTextContent(user.email);
    expect(screen.getByTestId('auth')).toHaveTextContent('true');
  });

  it('handles failed restoration as unauthenticated', async () => {
    authApi.restoreSession.mockRejectedValueOnce(new Error('no session'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    expect(screen.getByTestId('auth')).toHaveTextContent('false');
  });

  it('updates authentication state on login and logout', async () => {
    authApi.restoreSession.mockRejectedValueOnce(new Error('no session'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    expect(authApi.logout).toHaveBeenCalledTimes(1);
  });

  it('registration does not sign the user in', async () => {
    authApi.restoreSession.mockRejectedValueOnce(new Error('no session'));

    function RegisterProbe() {
      const { register, status } = useAuth();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <button
            type="button"
            onClick={() =>
              register({
                onboardingPath: 'REPORTER',
                name: 'Test User',
                email: 'user@example.com',
                password: 'Password123!',
                organizationId: 'org-1',
              })
            }
          >
            Register
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <RegisterProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    await waitFor(() => expect(authApi.register).toHaveBeenCalledTimes(1));
    expect(authApi.login).not.toHaveBeenCalled();
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
  });
});

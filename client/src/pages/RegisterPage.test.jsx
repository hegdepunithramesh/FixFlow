import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';

import RegisterPage from './RegisterPage';
import { renderWithProviders } from '../test/renderWithProviders';
import * as authApi from '../services/authApi';
import * as organizationApi from '../services/organizationApi';

vi.mock('../services/authApi', () => ({
  restoreSession: vi.fn(async () => {
    throw new Error('no session');
  }),
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  fetchMe: vi.fn(),
}));

vi.mock('../services/organizationApi', () => ({
  discover: vi.fn(),
}));

function fillCommon() {
  fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test User' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123!' } });
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<div>Login page</div>} />
    </Routes>,
    { route: '/register' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authApi.register.mockResolvedValue({ user: { id: 'u1' }, onboarding: { path: 'REPORTER' } });
  organizationApi.discover.mockResolvedValue({
    items: [
      {
        id: 'org-1',
        name: 'Acme College',
        type: 'college',
        city: 'Austin',
        state: 'TX',
        description: 'A public college',
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      },
    ],
    page: 1,
    limit: 50,
    total: 1,
    totalPages: 1,
  });
});

describe('RegisterPage', () => {
  it('submits the OWNER onboarding contract and does not auto-login', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Owner Create a new organization/ }));
    fillCommon();
    fireEvent.change(screen.getByLabelText('Organization name'), {
      target: { value: 'Acme College' },
    });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '1 Main St' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Austin' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'TX' } });
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '78701' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith({
        onboardingPath: 'OWNER',
        name: 'Test User',
        email: 'user@example.com',
        password: 'Password123!',
        organization: {
          name: 'Acme College',
          type: 'other',
          address: '1 Main St',
          city: 'Austin',
          state: 'TX',
          pinCode: '78701',
          visibility: 'PRIVATE',
        },
      }),
    );
    expect(authApi.login).not.toHaveBeenCalled();
    expect(await screen.findByText('Login page')).toBeVisible();
  });

  it('requires an organization and a join code for the REPORTER path', async () => {
    renderPage();
    expect(await screen.findByText('Acme College')).toBeVisible();
    fillCommon();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Select an organization to continue.')).toBeVisible();

    fireEvent.click(screen.getByRole('radio', { name: /Acme College/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith(
        expect.objectContaining({
          onboardingPath: 'REPORTER',
          organizationId: 'org-1',
        }),
      ),
    );
  });

  it('asks for a join code when the selected organization requires one', async () => {
    organizationApi.discover.mockResolvedValueOnce({
      items: [
        {
          id: 'org-2',
          name: 'Gated Org',
          type: 'company',
          city: 'Austin',
          state: 'TX',
          joining: { directJoiningEnabled: true, requireJoinCode: true },
          visibility: 'PUBLIC',
        },
      ],
      page: 1,
      limit: 50,
      total: 1,
      totalPages: 1,
    });
    renderPage();
    expect(await screen.findByText('Gated Org')).toBeVisible();
    fillCommon();
    fireEvent.click(screen.getByRole('radio', { name: /Gated Org/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Enter the join code for this organization.')).toBeVisible();

    fireEvent.change(screen.getByLabelText('Join code'), { target: { value: 'VALID123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: 'org-2', joinCode: 'VALID123' }),
      ),
    );
  });

  it('submits an ADMIN access request with the selected organization', async () => {
    renderPage();
    fireEvent.click(
      screen.getByRole('button', { name: /Admin Request access to an organization/ }),
    );
    expect(await screen.findByText('Acme College')).toBeVisible();
    fillCommon();
    fireEvent.click(screen.getByRole('radio', { name: /Acme College/ }));
    fireEvent.change(screen.getByLabelText('Reason for requesting access'), {
      target: { value: 'Operations lead' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith(
        expect.objectContaining({
          onboardingPath: 'ADMIN',
          organizationId: 'org-1',
          reason: 'Operations lead',
        }),
      ),
    );
  });

  it('submits the TECHNICIAN profile contract', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Technician Create a technician profile/ }));
    fillCommon();
    fireEvent.click(screen.getByLabelText('Electrical'));
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Ten years of electrical and HVAC work.' },
    });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Bengaluru' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'KA' } });
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '560001' } });
    fireEvent.change(screen.getByLabelText('Service areas (comma separated)'), {
      target: { value: 'Indiranagar, Koramangala' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() =>
      expect(authApi.register).toHaveBeenCalledWith(
        expect.objectContaining({
          onboardingPath: 'TECHNICIAN',
          specializations: ['Electrical'],
          currentLocation: { city: 'Bengaluru', state: 'KA', pinCode: '560001' },
          serviceAreas: ['Indiranagar', 'Koramangala'],
        }),
      ),
    );
  });
});

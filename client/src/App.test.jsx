import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import App from './App';

vi.mock('./services/authApi', () => ({
  restoreSession: vi.fn(async () => {
    throw new Error('no session');
  }),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

describe('App', () => {
  it('renders the public landing page at /', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      await screen.findByRole('heading', {
        name: 'Structured issue resolution for modern organizations.',
      }),
    ).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Get started' }).length).toBeGreaterThan(0);
  });

  it('routes unauthenticated users to sign in when visiting a protected route', async () => {
    window.history.pushState({}, '', '/organizations');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});

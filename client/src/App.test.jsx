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
  it('routes unauthenticated users to sign in', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});

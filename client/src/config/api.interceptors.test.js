import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './api';
import { refreshAccessToken } from '../auth/refresh';
import { clearAccessToken, setAccessToken } from '../auth/tokenStore';

vi.mock('../auth/refresh', () => ({ refreshAccessToken: vi.fn() }));

function response(config, status = 200, data = {}) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function unauthorized(config) {
  const error = new Error('Unauthorized');
  error.config = config;
  error.response = {
    status: 401,
    statusText: 'Unauthorized',
    headers: {},
    config,
    data: {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
    },
  };
  return error;
}

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  vi.clearAllMocks();
  clearAccessToken();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe('API refresh interceptor', () => {
  it('refreshes once and retries a 401 with the new token', async () => {
    refreshAccessToken.mockImplementation(async () => {
      setAccessToken('new-token');
      return 'new-token';
    });
    const adapter = vi
      .fn()
      .mockImplementationOnce((config) => Promise.reject(unauthorized(config)))
      .mockImplementationOnce((config) => Promise.resolve(response(config)));
    api.defaults.adapter = adapter;

    await api.get('/protected');

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
    const retriedConfig = adapter.mock.calls[1][0];
    expect(
      retriedConfig.headers.get?.('Authorization') || retriedConfig.headers.Authorization,
    ).toBe('Bearer new-token');
  });

  it('does not loop when refresh succeeds but the retry is still unauthorized', async () => {
    refreshAccessToken.mockResolvedValue('new-token');
    const adapter = vi.fn((config) => Promise.reject(unauthorized(config)));
    api.defaults.adapter = adapter;

    await expect(api.get('/protected')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  it('does not attempt refresh on auth endpoints', async () => {
    const adapter = vi.fn((config) => Promise.reject(unauthorized(config)));
    api.defaults.adapter = adapter;

    await expect(api.post('/api/auth/login', {}, { skipAuthRefresh: true })).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });

    expect(refreshAccessToken).not.toHaveBeenCalled();
    expect(adapter).toHaveBeenCalledTimes(1);
  });
});

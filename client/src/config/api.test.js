import { describe, expect, it, vi } from 'vitest';
import { api } from './api';

describe('API client', () => {
  it('uses the configured base URL and sends credentials', () => {
    expect(api.defaults.baseURL).toContain('localhost:4000');
    expect(api.defaults.withCredentials).toBe(true);
  });

  it('attaches the in-memory access token when present', async () => {
    const { setAccessToken, clearAccessToken } = await import('../auth/tokenStore');
    const adapter = vi.fn(async (config) => ({
      data: {},
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));
    api.defaults.adapter = adapter;
    setAccessToken('test-access-token');
    try {
      await api.get('/test');
      const config = adapter.mock.calls[0][0];
      expect(config.headers.get?.('Authorization') || config.headers.Authorization).toBe(
        'Bearer test-access-token',
      );
    } finally {
      clearAccessToken();
    }
  });
});

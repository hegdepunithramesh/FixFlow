import { describe, expect, it } from 'vitest';
import { api } from './api';

describe('API client', () => {
  it('uses the configured base URL and sends credentials', () => {
    expect(api.defaults.baseURL).toContain('localhost:4000');
    expect(api.defaults.withCredentials).toBe(true);
  });
});

const { accountKeyGenerator } = require('../../src/middleware/rateLimit');
const { makeTestEnv } = require('../helpers/testEnv');

describe('auth rate-limit keying', () => {
  it('derives a non-reversible account key from the normalized email', () => {
    const key = accountKeyGenerator(makeTestEnv())({
      parsed: { body: { email: 'user@example.com' } },
      ip: '127.0.0.1',
    });

    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(key).not.toContain('user@example.com');
  });

  it('uses a stable key for the same normalized email', () => {
    const generator = accountKeyGenerator(makeTestEnv());
    const first = generator({ parsed: { body: { email: 'user@example.com' } }, ip: '1.1.1.1' });
    const second = generator({ parsed: { body: { email: 'user@example.com' } }, ip: '2.2.2.2' });

    expect(first).toBe(second);
  });

  it('does not use a raw email when the body is missing', () => {
    const key = accountKeyGenerator(makeTestEnv())({ ip: '127.0.0.1' });
    expect(key).toBe('anon:127.0.0.1');
  });
});

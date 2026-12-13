const { hashPassword, verifyPassword, SALT_ROUNDS } = require('../../src/utils/password');

describe('password utilities', () => {
  it('hashes with bcrypt cost factor 12 and never stores plaintext', async () => {
    const hash = await hashPassword('Password123!');

    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(hash).not.toContain('Password123!');
    expect(SALT_ROUNDS).toBe(12);
  });

  it('verifies correct and incorrect passwords', async () => {
    const hash = await hashPassword('Password123!');

    await expect(verifyPassword('Password123!', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword!', hash)).resolves.toBe(false);
  });
});

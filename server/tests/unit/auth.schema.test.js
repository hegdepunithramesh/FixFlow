const { registerSchema, loginSchema } = require('../../src/validations/auth.schema');

describe('auth schemas', () => {
  it('normalizes email to lowercase on registration', () => {
    const parsed = registerSchema.parse({
      onboardingPath: 'REPORTER',
      organizationId: '507f1f77bcf86cd799439011',
      name: ' Test User ',
      email: ' USER@Example.COM ',
      password: 'Password123!',
    });

    expect(parsed.email).toBe('user@example.com');
    expect(parsed.name).toBe('Test User');
  });

  it('rejects unknown fields', () => {
    expect(() =>
      registerSchema.parse({
        onboardingPath: 'REPORTER',
        organizationId: '507f1f77bcf86cd799439011',
        name: 'Test User',
        email: 'user@example.com',
        password: 'Password123!',
        role: 'Owner',
      }),
    ).toThrow();
  });

  it('rejects invalid emails and short passwords', () => {
    expect(() =>
      registerSchema.parse({
        onboardingPath: 'REPORTER',
        organizationId: '507f1f77bcf86cd799439011',
        name: 'Test User',
        email: 'bad',
        password: 'Password123!',
      }),
    ).toThrow();
    expect(() =>
      registerSchema.parse({
        onboardingPath: 'REPORTER',
        organizationId: '507f1f77bcf86cd799439011',
        name: 'Test User',
        email: 'user@example.com',
        password: 'short',
      }),
    ).toThrow();
  });

  it('requires an organizationId for REPORTER registration', () => {
    expect(() =>
      registerSchema.parse({
        onboardingPath: 'REPORTER',
        name: 'Test User',
        email: 'user@example.com',
        password: 'Password123!',
      }),
    ).toThrow();
    expect(() =>
      registerSchema.parse({
        name: 'Test User',
        email: 'user@example.com',
        password: 'Password123!',
      }),
    ).toThrow();
  });

  it('validates login payloads', () => {
    expect(loginSchema.parse({ email: ' User@Example.com ', password: 'x' })).toEqual({
      email: 'user@example.com',
      password: 'x',
    });
    expect(() => loginSchema.parse({ email: 'user@example.com' })).toThrow();
  });
});

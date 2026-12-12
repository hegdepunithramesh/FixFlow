const { parseEnv } = require('../../src/config/env');

const base = {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/fixflow-test',
  CLIENT_ORIGINS: 'http://localhost:5173',
};

describe('parseEnv', () => {
  it('applies documented defaults', () => {
    const env = parseEnv(base);

    expect(env.PORT).toBe(4000);
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.RATE_LIMIT_WINDOW_MS).toBe(900000);
    expect(env.RATE_LIMIT_MAX).toBe(100);
  });

  it('parses a comma-separated exact origin allow-list', () => {
    const env = parseEnv({
      ...base,
      CLIENT_ORIGINS: 'https://app.fixflow.example, https://admin.fixflow.example',
    });

    expect(env.CLIENT_ORIGINS).toEqual([
      'https://app.fixflow.example',
      'https://admin.fixflow.example',
    ]);
  });

  it('rejects a missing MongoDB URI', () => {
    expect(() => parseEnv({ ...base, MONGODB_URI: '' })).toThrow(/MONGODB_URI/);
  });

  it('rejects origins containing a path', () => {
    expect(() => parseEnv({ ...base, CLIENT_ORIGINS: 'http://localhost:5173/app' })).toThrow(
      /CLIENT_ORIGINS/,
    );
  });

  it('does not read the developer environment', () => {
    const original = process.env.MONGODB_URI;
    process.env.MONGODB_URI = 'mongodb://should-not-be-used.invalid/db';

    try {
      expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
    } finally {
      if (original === undefined) {
        delete process.env.MONGODB_URI;
      } else {
        process.env.MONGODB_URI = original;
      }
    }
  });
});

const { createCorsOptions } = require('../../src/config/cors');
const { makeTestEnv } = require('../helpers/testEnv');

describe('createCorsOptions', () => {
  const env = makeTestEnv({ CLIENT_ORIGINS: 'http://localhost:5173' });

  it('allows an exact configured origin with credentials', () => {
    const callback = jest.fn();

    createCorsOptions(env).origin('http://localhost:5173', callback);

    expect(callback).toHaveBeenCalledWith(null, true);
    expect(createCorsOptions(env).credentials).toBe(true);
  });

  it('rejects an unlisted origin with 403', () => {
    const callback = jest.fn();

    createCorsOptions(env).origin('https://evil.example', callback);

    const error = callback.mock.calls[0][0];
    expect(error.status).toBe(403);
    expect(error.code).toBe('FORBIDDEN');
  });

  it('allows requests without an Origin header', () => {
    const callback = jest.fn();

    createCorsOptions(env).origin(undefined, callback);

    expect(callback).toHaveBeenCalledWith(null, true);
  });
});

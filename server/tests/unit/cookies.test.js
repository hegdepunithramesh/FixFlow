const { createCookieOptions } = require('../../src/config/cookies');
const { makeTestEnv } = require('../helpers/testEnv');

describe('createCookieOptions', () => {
  it('uses same-site, non-secure cookies in development', () => {
    const options = createCookieOptions(makeTestEnv({ NODE_ENV: 'development' }));

    expect(options).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/api/auth',
    });
  });

  it('uses first-party SameSite=Lax in production with a custom parent domain', () => {
    const options = createCookieOptions(
      makeTestEnv({ NODE_ENV: 'production', COOKIE_DOMAIN: '.fixflow.example' }),
    );

    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      domain: '.fixflow.example',
      path: '/api/auth',
    });
  });

  it('falls back to SameSite=None in production without a custom domain', () => {
    const options = createCookieOptions(makeTestEnv({ NODE_ENV: 'production' }));

    expect(options).toMatchObject({ secure: true, sameSite: 'none', path: '/api/auth' });
    expect(options.domain).toBeUndefined();
  });

  it('honours an explicit SameSite override', () => {
    const options = createCookieOptions(
      makeTestEnv({ NODE_ENV: 'production', COOKIE_SAME_SITE: 'none' }),
    );

    expect(options.sameSite).toBe('none');
  });
});

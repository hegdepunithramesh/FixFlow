const jwt = require('jsonwebtoken');
const request = require('supertest');

const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { startTestDb } = require('../helpers/testDb');
const {
  TRUSTED_ORIGIN,
  resetAuthDb,
  register,
  login,
  getRefreshCookie,
  uniqueEmail,
} = require('../helpers/authHelper');
const User = require('../../src/models/user.model');
const RefreshToken = require('../../src/models/refreshToken.model');
const Delivery = require('../../src/models/refreshTokenDelivery.model');
const { hashOpaqueToken } = require('../../src/utils/tokenCrypto');
const { COOKIE_NAME, ACCESS_TOKEN_TTL_SECONDS } = require('../../src/config/constants');

describe('authentication endpoints', () => {
  let database;
  let app;
  const env = makeTestEnv();

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([User.init(), RefreshToken.init(), Delivery.init()]);
  }, 120000);

  afterAll(async () => {
    await database.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env });
    await resetAuthDb();
  });

  it('registers an active account without logging in or exposing the hash', async () => {
    const email = uniqueEmail();
    const { response } = await register(app, { email });

    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ email, status: 'active' });
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.body.data).not.toHaveProperty('accessToken');
    expect(response.headers['set-cookie']).toBeUndefined();

    const stored = await User.findOne({ email }).select('+passwordHash');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(stored.passwordHash).not.toContain('Password123!');
  });

  it('rejects duplicate email registration', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const { response } = await register(app, { email });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('rejects invalid registration input', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({ name: 'A', email: 'bad', password: 'short', role: 'Owner' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and sets a secure refresh cookie', async () => {
    const email = uniqueEmail();
    await register(app, { email });

    const response = await login(app, email);
    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.body.data.expiresIn).toBe(ACCESS_TOKEN_TTL_SECONDS);
    expect(response.body.data.user.email).toBe(email);

    const cookie = getRefreshCookie(response);
    expect(cookie).toBeTruthy();
    const setCookie = response.headers['set-cookie'].join(' ');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Path=/api/auth');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).not.toContain('Secure');
  });

  it('rejects invalid credentials with a generic message', async () => {
    const email = uniqueEmail();
    await register(app, { email });

    const response = await login(app, email, 'WrongPassword!');
    expect(response.status).toBe(401);
    expect(response.body.error).toEqual({
      code: 'UNAUTHENTICATED',
      message: 'Invalid email or password',
    });
  });

  it('rejects login for a suspended account', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    await User.updateOne({ email }, { $set: { status: 'suspended' } });

    const response = await login(app, email);
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Invalid email or password');
  });

  it('protects /me and validates JWT algorithm, expiry and tampering', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const token = loginResponse.body.data.accessToken;

    const ok = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe(email);

    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const expired = jwt.sign({ sub: 'x', ver: 0 }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      expiresIn: -1,
    });
    const expiredResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(expiredResponse.status).toBe(401);

    const hs512 = jwt.sign({ sub: 'x', ver: 0 }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS512',
    });
    const hs512Response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${hs512}`);
    expect(hs512Response.status).toBe(401);

    const none = jwt.sign({ sub: 'x', ver: 0 }, '', { algorithm: 'none' });
    const noneResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${none}`);
    expect(noneResponse.status).toBe(401);

    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    const tamperedResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedResponse.status).toBe(401);
  });

  it('rotates the refresh token and stores only hashes', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const firstCookie = getRefreshCookie(loginResponse);

    const stored = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(firstCookie) });
    expect(stored).not.toBeNull();
    expect(JSON.stringify(stored)).not.toContain(firstCookie);

    const refreshResponse = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${firstCookie}`);

    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body.data.accessToken).toBeTruthy();
    const secondCookie = getRefreshCookie(refreshResponse);
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    const rotated = await RefreshToken.findById(stored._id);
    expect(rotated.replacedBy).toBeTruthy();
    expect(rotated.rotatedAt).toBeTruthy();
    expect(await RefreshToken.findOne({ tokenHash: hashOpaqueToken(secondCookie) })).not.toBeNull();
  });

  it('detects reuse after the grace window and revokes the family', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const firstCookie = getRefreshCookie(loginResponse);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${firstCookie}`);
    expect(refreshed.status).toBe(200);

    const record = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(firstCookie) });
    record.rotatedAt = new Date(Date.now() - 60 * 1000);
    await record.save();
    const versionBefore = (await User.findOne({ email }).select('tokenVersion')).tokenVersion;

    const reuse = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${firstCookie}`);

    expect(reuse.status).toBe(401);
    const latest = await RefreshToken.findOne({ familyId: record.familyId });
    expect(latest.revokedAt).toBeTruthy();
    const versionAfter = (await User.findOne({ email }).select('tokenVersion')).tokenVersion;
    expect(versionAfter).toBe(versionBefore + 1);
  });

  it('handles concurrent refresh requests without revoking the family', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);

    const results = await Promise.all([
      request(app)
        .post('/api/auth/refresh')
        .set('Origin', TRUSTED_ORIGIN)
        .set('Cookie', `${COOKIE_NAME}=${cookie}`),
      request(app)
        .post('/api/auth/refresh')
        .set('Origin', TRUSTED_ORIGIN)
        .set('Cookie', `${COOKIE_NAME}=${cookie}`),
    ]);

    const statuses = results.map((result) => result.status).sort();
    expect(statuses[0]).toBe(200);
    expect([200, 409]).toContain(statuses[1]);
    expect(Delivery).toBeTruthy();

    const delivered = results.filter((result) => result.status === 200).map(getRefreshCookie);
    if (delivered.length === 2) {
      expect(hashOpaqueToken(delivered[0])).toBe(hashOpaqueToken(delivered[1]));
    }

    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(cookie) });
    const family = await RefreshToken.find({ familyId: parent.familyId });
    expect(family.some((token) => token.revokedAt)).toBe(false);
    const envelopes = await Delivery.find({ parentId: parent._id });
    expect(envelopes).toHaveLength(1);
    const successors = await RefreshToken.find({ parentId: parent._id });
    expect(successors).toHaveLength(1);
  });

  it('revokes only the current family on logout and clears the cookie', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);

    const response = await request(app)
      .post('/api/auth/logout')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);

    expect(response.status).toBe(204);
    expect(response.headers['set-cookie'].join(' ')).toContain(`${COOKIE_NAME}=;`);

    const refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);
    expect(refresh.status).toBe(401);
  });

  it('logout-all requires a token, revokes every family and increments tokenVersion', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const firstLogin = await login(app, email);
    const accessToken = firstLogin.body.data.accessToken;
    const secondLogin = await login(app, email);

    const withoutToken = await request(app)
      .post('/api/auth/logout-all')
      .set('Origin', TRUSTED_ORIGIN);
    expect(withoutToken.status).toBe(401);

    const before = (await User.findOne({ email }).select('tokenVersion')).tokenVersion;
    const response = await request(app)
      .post('/api/auth/logout-all')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(204);
    const after = (await User.findOne({ email }).select('tokenVersion')).tokenVersion;
    expect(after).toBe(before + 1);

    const active = await RefreshToken.countDocuments({ revokedAt: null });
    expect(active).toBe(0);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(401);
    expect(secondLogin.status).toBe(200);
  });

  it('rejects expired and revoked refresh tokens', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);
    const record = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(cookie) });

    record.expiresAt = new Date(Date.now() - 1000);
    await record.save();

    const expired = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);
    expect(expired.status).toBe(401);

    record.expiresAt = new Date(Date.now() + 60000);
    record.revokedAt = new Date();
    await record.save();

    const revoked = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);
    expect(revoked.status).toBe(401);
  });

  it('treats fingerprint mismatch inside the grace window as a soft signal', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);
    expect(refreshed.status).toBe(200);

    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(cookie) });
    parent.rotationContext = { ipHash: 'different-ip', userAgentHash: 'different-agent' };
    await parent.save();

    const mismatch = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);

    expect(mismatch.status).toBe(200);
    const stillActive = await RefreshToken.findById(parent._id);
    expect(stillActive.revokedAt).toBeNull();
  });

  it('deletes a delivery envelope once its successor is successfully used', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const firstCookie = getRefreshCookie(loginResponse);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${firstCookie}`);
    const secondCookie = getRefreshCookie(refreshed);

    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(firstCookie) });
    expect(await Delivery.countDocuments({ parentId: parent._id })).toBe(1);

    const useSuccessor = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${secondCookie}`);
    expect(useSuccessor.status).toBe(200);

    const successor = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(secondCookie) });
    expect(await Delivery.countDocuments({ successorId: successor._id })).toBe(0);
  });

  it('throttles failed logins without counting successful logins', async () => {
    const limitedEnv = makeTestEnv({
      REGISTER_RATE_LIMIT_MAX: 10,
      LOGIN_RATE_LIMIT_MAX: 1,
      FAILED_LOGIN_RATE_LIMIT_MAX: 1,
      REFRESH_RATE_LIMIT_MAX: 30,
      LOGOUT_RATE_LIMIT_MAX: 30,
    });
    const limitedApp = createTestApp({ env: limitedEnv });
    const email = uniqueEmail();
    await register(limitedApp, { email });

    expect((await login(limitedApp, email)).status).toBe(200);
    expect((await login(limitedApp, email)).status).toBe(200);

    expect((await login(limitedApp, email, 'WrongPassword!')).status).toBe(401);
    const throttled = await login(limitedApp, email, 'WrongPassword!');
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe('RATE_LIMITED');
  });

  it('sets Secure and custom Domain on production refresh cookies', async () => {
    const productionEnv = makeTestEnv({
      NODE_ENV: 'production',
      COOKIE_DOMAIN: '.fixflow.example',
    });
    const productionApp = createTestApp({ env: productionEnv });
    const email = uniqueEmail();
    await register(productionApp, { email });

    const response = await login(productionApp, email);
    const setCookie = response.headers['set-cookie'].join(' ');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('Domain=.fixflow.example');
    expect(setCookie).toContain('SameSite=Lax');
  });

  it('logout-all clears an existing refresh cookie', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);

    const response = await request(app)
      .post('/api/auth/logout-all')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Authorization', `Bearer ${loginResponse.body.data.accessToken}`)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);

    expect(response.status).toBe(204);
    expect(response.headers['set-cookie'].join(' ')).toContain(`${COOKIE_NAME}=;`);
  });

  it('enforces Origin/Referer validation on auth mutations', async () => {
    const email = uniqueEmail();
    const body = {
      onboardingPath: 'OWNER',
      name: 'Test User',
      email,
      phone: '+14155550100',
      password: 'Password123!',
      organization: {
        name: 'Test Organization',
        type: 'other',
        address: '1 Test Street',
        city: 'Testville',
        state: 'TS',
        pinCode: '12345',
      },
    };

    const badOrigin = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://evil.example')
      .send(body);
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('FORBIDDEN');

    const refererOnly = await request(app)
      .post('/api/auth/register')
      .set('Referer', `${TRUSTED_ORIGIN}/register`)
      .send(body);
    expect(refererOnly.status).toBe(201);

    const badLoginOrigin = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email, password: 'Password123!' });
    expect(badLoginOrigin.status).toBe(403);
  });

  it('performs a dummy bcrypt comparison for unknown accounts', async () => {
    const passwordUtils = require('../../src/utils/password');
    const spy = jest.spyOn(passwordUtils, 'compareWithDummy');

    try {
      const response = await login(app, uniqueEmail());
      expect(response.status).toBe(401);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('records informational deliveredAt after a successful refresh', async () => {
    const email = uniqueEmail();
    await register(app, { email });
    const loginResponse = await login(app, email);
    const cookie = getRefreshCookie(loginResponse);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', TRUSTED_ORIGIN)
      .set('Cookie', `${COOKIE_NAME}=${cookie}`);
    expect(refreshed.status).toBe(200);

    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(cookie) });
    const envelope = await Delivery.findOne({ parentId: parent._id });
    expect(envelope.deliveredAt).toBeTruthy();
  });
});

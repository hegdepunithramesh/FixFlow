const request = require('supertest');
const { Types } = require('mongoose');

const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { startTestDb } = require('../helpers/testDb');
const { TRUSTED_ORIGIN, resetAuthDb } = require('../helpers/authHelper');
const {
  addMs,
  createUserWithSession,
  createEnvelope,
  createSuccessor,
} = require('../helpers/sessionHelper');
const User = require('../../src/models/user.model');
const RefreshToken = require('../../src/models/refreshToken.model');
const Delivery = require('../../src/models/refreshTokenDelivery.model');
const { generateOpaqueToken, hashOpaqueToken } = require('../../src/utils/tokenCrypto');
const tokenService = require('../../src/services/token.service');
const { COOKIE_NAME, RECOVERY_WINDOW_MS } = require('../../src/config/constants');

function refresh(app, cookie) {
  return request(app)
    .post('/api/auth/refresh')
    .set('Origin', TRUSTED_ORIGIN)
    .set('Cookie', `${COOKIE_NAME}=${cookie}`);
}

describe('refresh rotation crash recovery', () => {
  let database;
  let app;
  const env = makeTestEnv();
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([User.init(), RefreshToken.init(), Delivery.init()]);
  }, 120000);

  afterAll(async () => {
    await database.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env, logger });
    await resetAuthDb();
    jest.clearAllMocks();
  });

  it('recovers a successor when the envelope exists but the successor does not', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: rawSuccessor,
      env,
    });

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(200);

    const recovered = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(rawSuccessor),
    });
    expect(recovered).not.toBeNull();
    expect(recovered._id.toString()).toBe(successorId.toString());

    const finalized = await RefreshToken.findById(parent._id);
    expect(finalized.replacedBy.toString()).toBe(successorId.toString());
    expect(await Delivery.countDocuments({ parentId: parent._id })).toBe(1);
  });

  it('finalizes from an existing envelope and successor when the parent is unfinished', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    await createEnvelope({ parentId: parent._id, successorId, rawToken: rawSuccessor, env });
    await createSuccessor({ parent, successorId, rawToken: rawSuccessor });

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(200);
    expect(await RefreshToken.countDocuments({ parentId: parent._id })).toBe(1);

    const finalized = await RefreshToken.findById(parent._id);
    expect(finalized.replacedBy.toString()).toBe(successorId.toString());
  });

  it('redelivers the recovered token when the parent was finalized but the cookie was lost', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    await createEnvelope({ parentId: parent._id, successorId, rawToken: rawSuccessor, env });
    await createSuccessor({ parent, successorId, rawToken: rawSuccessor });

    parent.replacedBy = successorId;
    parent.rotatedAt = new Date();
    parent.rotationContext = { ipHash: 'ip', userAgentHash: 'ua' };
    await parent.save();

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(200);

    const cookie = response.headers['set-cookie'].find((value) =>
      value.startsWith(`${COOKIE_NAME}=`),
    );
    const delivered = cookie.split(';')[0].slice(COOKIE_NAME.length + 1);
    expect(hashOpaqueToken(delivered)).toBe(hashOpaqueToken(rawSuccessor));
  });

  it('returns a retryable race response when a finalized parent has no envelope', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    await createSuccessor({ parent, successorId, rawToken: rawSuccessor });

    parent.replacedBy = successorId;
    parent.rotatedAt = new Date();
    await parent.save();

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('REFRESH_RACE');
  });

  it('returns 503 without mutating state when the encryption key is unavailable', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: generateOpaqueToken(),
      env,
      keyId: 'v-unknown',
    });

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const unchanged = await RefreshToken.findById(parent._id);
    expect(unchanged.replacedBy).toBeNull();
    expect(unchanged.rotationLeaseId).toBeNull();
  });

  it('treats an invalid authentication tag as a security failure', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const envelope = await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: generateOpaqueToken(),
      env,
    });
    envelope.ciphertext = Buffer.from('tampered').toString('base64');
    await envelope.save();

    const versionBefore = (await User.findById(session.user._id).select('tokenVersion'))
      .tokenVersion;
    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(401);

    const family = await RefreshToken.find({ familyId: session.familyId });
    expect(family.every((token) => token.revokedAt !== null)).toBe(true);
    const versionAfter = (await User.findById(session.user._id).select('tokenVersion'))
      .tokenVersion;
    expect(versionAfter).toBe(versionBefore + 1);
  });

  it('cleans up incomplete envelopes during reconciliation', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    await createEnvelope({
      parentId: parent._id,
      successorId: new Types.ObjectId(),
      rawToken: generateOpaqueToken(),
      env,
      createdAt: addMs(new Date(), -RECOVERY_WINDOW_MS - 1000),
    });

    await tokenService.reconcileAbandonedRotations(logger, env);

    expect(await Delivery.countDocuments({ parentId: parent._id })).toBe(0);
  });

  it('does not recover an already-consumed parent token', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: generateOpaqueToken(),
      env,
    });
    await createSuccessor({
      parent,
      successorId,
      rawToken: generateOpaqueToken(),
    });

    parent.replacedBy = successorId;
    parent.rotatedAt = addMs(new Date(), -60 * 1000);
    await parent.save();

    const response = await refresh(app, session.rawToken);
    expect(response.status).toBe(401);

    const family = await RefreshToken.find({ familyId: session.familyId });
    expect(family.every((token) => token.revokedAt !== null)).toBe(true);
  });

  it('prevents duplicate envelopes and duplicate successors by unique index', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: generateOpaqueToken(),
      env,
    });

    await expect(
      createEnvelope({
        parentId: parent._id,
        successorId: new Types.ObjectId(),
        rawToken: generateOpaqueToken(),
        env,
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await createSuccessor({
      parent,
      successorId,
      rawToken: generateOpaqueToken(),
    });

    await expect(
      createSuccessor({
        parent,
        successorId: new Types.ObjectId(),
        rawToken: generateOpaqueToken(),
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('leaves no active successor or envelope when logout-all races rotation', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const accessToken = tokenService.issueAccessToken(session.user, env);
    const originalCreate = Delivery.create.bind(Delivery);
    const spy = jest.spyOn(Delivery, 'create').mockImplementation(async (doc) => {
      await new Promise((resolve) => setTimeout(resolve, 80));
      return originalCreate(doc);
    });

    try {
      const rotation = refresh(app, session.rawToken);
      const logoutResponse = await request(app)
        .post('/api/auth/logout-all')
        .set('Origin', TRUSTED_ORIGIN)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(logoutResponse.status).toBe(204);
      const rotationResponse = await rotation;
      expect(rotationResponse.status).toBe(401);
    } finally {
      spy.mockRestore();
    }

    const familyTokens = await RefreshToken.find({ familyId: session.familyId });
    expect(familyTokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(await Delivery.countDocuments({ familyId: session.familyId })).toBe(0);

    const retry = await refresh(app, session.rawToken);
    expect(retry.status).toBe(401);
    const successor = await RefreshToken.findOne({ parentId: parent._id });
    if (successor) expect(successor.revokedAt).toBeTruthy();
  });

  it('revokes the family when reconciliation finds a corrupt envelope', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    const envelope = await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: rawSuccessor,
      env,
      createdAt: addMs(new Date(), -RECOVERY_WINDOW_MS - 1000),
      purgeAt: addMs(new Date(), RECOVERY_WINDOW_MS),
    });
    await createSuccessor({ parent, successorId, rawToken: rawSuccessor });
    envelope.authTag = Buffer.from('invalid-tag').toString('base64');
    await envelope.save();

    const versionBefore = (await User.findById(session.user._id).select('tokenVersion'))
      .tokenVersion;
    await tokenService.reconcileAbandonedRotations(logger, env);

    const freshParent = await RefreshToken.findById(parent._id);
    expect(freshParent.replacedBy).toBeNull();
    const family = await RefreshToken.find({ familyId: session.familyId });
    expect(family.every((token) => token.revokedAt !== null)).toBe(true);
    const versionAfter = (await User.findById(session.user._id).select('tokenVersion'))
      .tokenVersion;
    expect(versionAfter).toBe(versionBefore + 1);
    expect(await Delivery.countDocuments({ _id: envelope._id })).toBe(0);
  });

  it('leaves reconciliation state unchanged when the envelope key is unavailable', async () => {
    const session = await createUserWithSession();
    const parent = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(session.rawToken) });
    const successorId = new Types.ObjectId();
    const rawSuccessor = generateOpaqueToken();
    const envelope = await createEnvelope({
      parentId: parent._id,
      successorId,
      rawToken: rawSuccessor,
      env,
      keyId: 'v-unknown',
      createdAt: addMs(new Date(), -RECOVERY_WINDOW_MS - 1000),
      purgeAt: addMs(new Date(), RECOVERY_WINDOW_MS),
    });
    await createSuccessor({ parent, successorId, rawToken: rawSuccessor });

    await tokenService.reconcileAbandonedRotations(logger, env);

    const freshParent = await RefreshToken.findById(parent._id);
    expect(freshParent.replacedBy).toBeNull();
    expect(freshParent.revokedAt).toBeNull();
    expect(await Delivery.countDocuments({ _id: envelope._id })).toBe(1);
  });
});

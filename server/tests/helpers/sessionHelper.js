const { Types } = require('mongoose');
const User = require('../../src/models/user.model');
const RefreshToken = require('../../src/models/refreshToken.model');
const Delivery = require('../../src/models/refreshTokenDelivery.model');
const { hashPassword } = require('../../src/utils/password');
const { generateOpaqueToken, hashOpaqueToken } = require('../../src/utils/tokenCrypto');
const { encryptToken } = require('../../src/utils/tokenEncryption');
const {
  REFRESH_TOKEN_TTL_MS,
  RETENTION_MS,
  RECOVERY_WINDOW_MS,
} = require('../../src/config/constants');

function addMs(date, ms) {
  return new Date(date.getTime() + ms);
}

async function createUserWithSession(email = `session-${new Types.ObjectId()}@example.com`) {
  const passwordHash = await hashPassword('Password123!');
  const user = await User.create({ name: 'Session User', email, passwordHash });
  const now = new Date();
  const familyId = new Types.ObjectId().toString();
  const rawToken = generateOpaqueToken();

  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashOpaqueToken(rawToken),
    familyId,
    expiresAt: addMs(now, REFRESH_TOKEN_TTL_MS),
    purgeAt: addMs(now, REFRESH_TOKEN_TTL_MS + RETENTION_MS),
  });

  return { user, rawToken, familyId };
}

async function createEnvelope({
  parentId,
  successorId,
  rawToken,
  env,
  createdAt = new Date(),
  purgeAt,
  keyId,
  familyId,
}) {
  const encrypted = encryptToken(rawToken, env);
  if (keyId) encrypted.keyId = keyId;
  const resolvedFamilyId =
    familyId ?? (await RefreshToken.findById(parentId).select('familyId'))?.familyId ?? 'unknown';

  return Delivery.create({
    _id: successorId,
    parentId,
    successorId,
    familyId: resolvedFamilyId,
    ...encrypted,
    createdAt,
    purgeAt: purgeAt ?? addMs(createdAt, RECOVERY_WINDOW_MS),
  });
}

async function createSuccessor({ parent, successorId, rawToken }) {
  const now = new Date();
  return RefreshToken.create({
    _id: successorId,
    userId: parent.userId,
    tokenHash: hashOpaqueToken(rawToken),
    familyId: parent.familyId,
    parentId: parent._id,
    expiresAt: addMs(now, REFRESH_TOKEN_TTL_MS),
    purgeAt: addMs(now, REFRESH_TOKEN_TTL_MS + RETENTION_MS),
  });
}

module.exports = {
  addMs,
  createUserWithSession,
  createEnvelope,
  createSuccessor,
};

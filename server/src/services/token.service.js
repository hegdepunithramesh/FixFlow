const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const User = require('../models/user.model');
const RefreshToken = require('../models/refreshToken.model');
const Delivery = require('../models/refreshTokenDelivery.model');
const { AppError } = require('../utils/AppError');
const { generateOpaqueToken, hashOpaqueToken } = require('../utils/tokenCrypto');
const { encryptToken, decryptToken } = require('../utils/tokenEncryption');
const {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_MS,
  RETENTION_MS,
  REFRESH_GRACE_WINDOW_MS,
  ROTATION_LEASE_MS,
  RECOVERY_WINDOW_MS,
} = require('../config/constants');

function addMs(date, ms) {
  return new Date(date.getTime() + ms);
}

function isDuplicateKeyError(error) {
  return Boolean(error && error.code === 11000);
}

function unauthenticated() {
  return new AppError(401, 'UNAUTHENTICATED', 'Authentication failed');
}

function issueAccessToken(user, env) {
  return jwt.sign({ sub: user._id.toString(), ver: user.tokenVersion }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    jwtid: randomUUID(),
  });
}

function verifyAccessToken(token, env) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
}

async function createInitialSession(userId, env, context) {
  const now = new Date();
  const familyId = randomUUID();
  const rawToken = generateOpaqueToken();

  await RefreshToken.create({
    userId,
    tokenHash: hashOpaqueToken(rawToken),
    familyId,
    expiresAt: addMs(now, REFRESH_TOKEN_TTL_MS),
    purgeAt: addMs(now, REFRESH_TOKEN_TTL_MS + RETENTION_MS),
    rotationContext: context,
  });

  return rawToken;
}

async function deleteEnvelopesForTokens(tokens) {
  const ids = tokens.map((token) => token._id);
  if (ids.length > 0) {
    await Delivery.deleteMany({ successorId: { $in: ids } });
  }
}

async function revokeSuccessorAndEnvelope(successorId, envelopeId) {
  const now = new Date();
  if (successorId) {
    await RefreshToken.updateOne(
      { _id: successorId, revokedAt: null },
      { $set: { revokedAt: now, purgeAt: addMs(now, RETENTION_MS) } },
    );
  }
  if (envelopeId) {
    await Delivery.deleteOne({ _id: envelopeId });
  }
}

async function revokeFamily(familyId, { incrementVersion = false } = {}) {
  const now = new Date();
  const tokens = await RefreshToken.find({ familyId }).select('_id userId');

  await RefreshToken.updateMany(
    { familyId, revokedAt: null },
    { $set: { revokedAt: now, purgeAt: addMs(now, RETENTION_MS) } },
  );

  // Re-query after the update so successors created during the race are covered.
  const affected = await RefreshToken.find({ familyId }).select('_id');
  await Promise.all([
    Delivery.deleteMany({ familyId }),
    deleteEnvelopesForTokens(affected),
    deleteEnvelopesForTokens(tokens),
  ]);

  if (incrementVersion && tokens.length > 0) {
    await User.updateOne({ _id: tokens[0].userId }, { $inc: { tokenVersion: 1 } });
  }
}

async function revokeAllForUser(userId) {
  const now = new Date();
  const familyIds = await RefreshToken.distinct('familyId', { userId });
  const tokens = await RefreshToken.find({ userId }).select('_id');

  await RefreshToken.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: now, purgeAt: addMs(now, RETENTION_MS) } },
  );

  const affected = await RefreshToken.find({ userId }).select('_id');
  await Promise.all([
    Delivery.deleteMany({ familyId: { $in: familyIds } }),
    deleteEnvelopesForTokens(affected),
    deleteEnvelopesForTokens(tokens),
  ]);

  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

async function revokeRefreshToken(rawToken) {
  const record = await RefreshToken.findOne({ tokenHash: hashOpaqueToken(rawToken) });
  if (!record) return;
  await revokeFamily(record.familyId);
}

async function loadActiveUser(userId) {
  const user = await User.findById(userId).select('status tokenVersion');
  if (!user || user.status !== 'active') throw unauthenticated();
  return user;
}

async function completeRace(record, env, context, logger) {
  const now = new Date();

  if (
    !record.rotatedAt ||
    now.getTime() - record.rotatedAt.getTime() > REFRESH_GRACE_WINDOW_MS ||
    record.revokedAt
  ) {
    await revokeFamily(record.familyId, { incrementVersion: true });
    throw unauthenticated();
  }

  const successor = await RefreshToken.findById(record.replacedBy);
  if (!successor || successor.revokedAt || successor.expiresAt <= now) {
    await revokeFamily(record.familyId, { incrementVersion: true });
    throw unauthenticated();
  }

  if (
    record.rotationContext &&
    (record.rotationContext.ipHash !== context.ipHash ||
      record.rotationContext.userAgentHash !== context.userAgentHash)
  ) {
    logger.warn(
      { familyId: record.familyId, event: 'refresh.fingerprint_mismatch' },
      'refresh fingerprint mismatch within grace window',
    );
  }

  const envelope = await Delivery.findOne({ successorId: successor._id });
  if (!envelope) {
    throw new AppError(409, 'REFRESH_RACE', 'Refresh already completed');
  }

  const decrypted = decryptToken(envelope, env);
  if (decrypted.status === 'key_unavailable') {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Session temporarily unavailable');
  }
  if (decrypted.status === 'auth_failed') {
    await revokeFamily(record.familyId, { incrementVersion: true });
    throw unauthenticated();
  }

  const user = await loadActiveUser(record.userId);
  return {
    accessToken: issueAccessToken(user, env),
    refreshToken: decrypted.value,
    envelopeId: envelope._id.toString(),
  };
}

async function rotateRefreshToken(rawToken, env, context, logger) {
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  const record = await RefreshToken.findOne({ tokenHash });

  if (!record || record.revokedAt || record.expiresAt <= now) {
    throw unauthenticated();
  }

  if (record.replacedBy) {
    return completeRace(record, env, context, logger);
  }

  await Delivery.deleteMany({ successorId: record._id });

  const leaseId = randomUUID();
  const claim = await RefreshToken.findOneAndUpdate(
    {
      _id: record._id,
      revokedAt: null,
      replacedBy: null,
      $or: [
        { rotationLeaseAt: null },
        { rotationLeaseAt: { $lt: addMs(now, -ROTATION_LEASE_MS) } },
      ],
    },
    { $set: { rotationLeaseId: leaseId, rotationLeaseAt: now } },
    { returnDocument: 'after' },
  );

  if (!claim) {
    const fresh = await RefreshToken.findById(record._id);
    if (!fresh || fresh.revokedAt || fresh.expiresAt <= now) throw unauthenticated();
    if (fresh.replacedBy) return completeRace(fresh, env, context, logger);
    throw new AppError(409, 'REFRESH_IN_PROGRESS', 'Refresh already in progress');
  }

  let envelope = null;
  let finalized = false;

  try {
    let current = await RefreshToken.findById(claim._id);
    if (!current || current.revokedAt || current.expiresAt <= now || current.replacedBy) {
      if (current?.replacedBy) return completeRace(current, env, context, logger);
      throw unauthenticated();
    }

    envelope = await Delivery.findOne({ parentId: claim._id });
    if (!envelope) {
      const successorId = new mongoose.Types.ObjectId();
      const rawSuccessor = generateOpaqueToken();
      const encrypted = encryptToken(rawSuccessor, env);

      try {
        envelope = await Delivery.create({
          _id: successorId,
          parentId: claim._id,
          successorId,
          familyId: current.familyId,
          ...encrypted,
          createdAt: now,
          purgeAt: addMs(now, RECOVERY_WINDOW_MS),
        });
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        envelope = await Delivery.findOne({ parentId: claim._id });
        if (!envelope) throw error;
      }
    }

    const decrypted = decryptToken(envelope, env);
    if (decrypted.status === 'key_unavailable') {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Session temporarily unavailable');
    }
    if (decrypted.status === 'auth_failed') {
      await revokeFamily(current.familyId, { incrementVersion: true });
      throw unauthenticated();
    }

    // Recheck family state before creating the successor.
    current = await RefreshToken.findById(claim._id);
    if (!current || current.revokedAt || current.expiresAt <= now) {
      throw unauthenticated();
    }
    if (current.replacedBy) {
      if (!current.replacedBy.equals(envelope.successorId)) {
        await revokeSuccessorAndEnvelope(envelope.successorId, envelope._id);
      }
      return completeRace(current, env, context, logger);
    }

    const rawSuccessor = decrypted.value;
    const successorHash = hashOpaqueToken(rawSuccessor);

    try {
      await RefreshToken.updateOne(
        { _id: envelope.successorId },
        {
          $setOnInsert: {
            userId: current.userId,
            tokenHash: successorHash,
            familyId: current.familyId,
            parentId: current._id,
            expiresAt: addMs(now, REFRESH_TOKEN_TTL_MS),
            purgeAt: addMs(now, REFRESH_TOKEN_TTL_MS + RETENTION_MS),
            revokedAt: null,
            replacedBy: null,
            rotatedAt: null,
            rotationLeaseId: null,
            rotationLeaseAt: null,
            rotationContext: null,
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }

    const finalizedDoc = await RefreshToken.findOneAndUpdate(
      {
        _id: claim._id,
        rotationLeaseId: leaseId,
        replacedBy: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          replacedBy: envelope.successorId,
          rotatedAt: now,
          rotationContext: context,
          purgeAt: addMs(now, RETENTION_MS),
          rotationLeaseId: null,
          rotationLeaseAt: null,
        },
      },
      { returnDocument: 'after' },
    );

    if (!finalizedDoc) {
      const fresh = await RefreshToken.findById(claim._id);
      if (!fresh || fresh.revokedAt || fresh.expiresAt <= now) {
        await revokeSuccessorAndEnvelope(envelope.successorId, envelope._id);
        throw unauthenticated();
      }
      if (fresh.replacedBy) {
        if (!fresh.replacedBy.equals(envelope.successorId)) {
          await revokeSuccessorAndEnvelope(envelope.successorId, envelope._id);
        }
        return completeRace(fresh, env, context, logger);
      }
      throw new AppError(409, 'REFRESH_IN_PROGRESS', 'Refresh already in progress');
    }

    finalized = true;
    await Delivery.updateOne(
      { _id: envelope._id, finalizedAt: null },
      { $set: { finalizedAt: now, purgeAt: addMs(now, RECOVERY_WINDOW_MS) } },
    );

    const user = await loadActiveUser(current.userId);
    return {
      accessToken: issueAccessToken(user, env),
      refreshToken: rawSuccessor,
      envelopeId: envelope._id.toString(),
    };
  } catch (error) {
    await RefreshToken.updateOne(
      { _id: claim._id, rotationLeaseId: leaseId },
      { $set: { rotationLeaseId: null, rotationLeaseAt: null } },
    );

    if (!finalized && envelope) {
      const parentNow = await RefreshToken.findById(claim._id);
      const pointsToOurSuccessor =
        parentNow?.replacedBy && parentNow.replacedBy.equals(envelope.successorId);
      if (
        !parentNow ||
        parentNow.revokedAt ||
        parentNow.expiresAt <= now ||
        !pointsToOurSuccessor
      ) {
        await revokeSuccessorAndEnvelope(envelope.successorId, envelope._id);
      }
    }

    throw error;
  }
}

async function markDelivered(envelopeId) {
  if (!envelopeId) return;
  try {
    await Delivery.updateOne(
      { _id: envelopeId, deliveredAt: null },
      { $set: { deliveredAt: new Date() } },
    );
  } catch {
    // Informational only; never fails the response.
  }
}

async function reconcileAbandonedRotations(logger, env) {
  const now = new Date();
  const envelopes = await Delivery.find({
    createdAt: { $lt: addMs(now, -RECOVERY_WINDOW_MS) },
  });

  for (const envelope of envelopes) {
    const parent = await RefreshToken.findById(envelope.parentId);
    if (!parent) {
      await Delivery.deleteOne({ _id: envelope._id });
      continue;
    }

    const decrypted = decryptToken(envelope, env);
    if (decrypted.status === 'key_unavailable') {
      // Retry later when the key is restored.
      continue;
    }
    if (decrypted.status === 'auth_failed') {
      await revokeFamily(parent.familyId, { incrementVersion: true });
      logger.warn(
        { event: 'refresh.envelope_integrity_failure', familyId: parent.familyId },
        'corrupt delivery envelope; family revoked',
      );
      continue;
    }

    const successor = await RefreshToken.findById(envelope.successorId);
    if (!successor) {
      await Delivery.deleteOne({ _id: envelope._id });
      continue;
    }

    if (hashOpaqueToken(decrypted.value) !== successor.tokenHash) {
      await revokeFamily(parent.familyId, { incrementVersion: true });
      logger.warn(
        { event: 'refresh.envelope_mismatch', familyId: parent.familyId },
        'envelope token does not match successor; family revoked',
      );
      continue;
    }

    if (parent.revokedAt || parent.expiresAt <= now || successor.revokedAt) {
      await revokeSuccessorAndEnvelope(successor._id, envelope._id);
      continue;
    }

    if (parent.replacedBy) {
      if (!parent.replacedBy.equals(successor._id)) {
        await revokeSuccessorAndEnvelope(successor._id, envelope._id);
      } else if (!envelope.finalizedAt) {
        envelope.finalizedAt = now;
        envelope.purgeAt = addMs(now, RECOVERY_WINDOW_MS);
        await envelope.save();
      }
      continue;
    }

    const leaseExpired =
      parent.rotationLeaseAt &&
      parent.rotationLeaseAt.getTime() < addMs(now, -(ROTATION_LEASE_MS + 5000)).getTime();

    if (leaseExpired) {
      parent.replacedBy = successor._id;
      parent.rotatedAt = now;
      parent.purgeAt = addMs(now, RETENTION_MS);
      parent.rotationLeaseId = null;
      parent.rotationLeaseAt = null;
      await parent.save();

      envelope.finalizedAt = now;
      envelope.purgeAt = addMs(now, RECOVERY_WINDOW_MS);
      await envelope.save();
      logger.info({ event: 'refresh.rotation_recovered' }, 'abandoned rotation finalized');
    }
  }

  const orphanSuccessors = await RefreshToken.find({
    parentId: { $ne: null },
    revokedAt: null,
  }).select('parentId');

  for (const successor of orphanSuccessors) {
    const parent = await RefreshToken.findById(successor.parentId);
    if (!parent || parent.revokedAt || parent.expiresAt <= now) {
      await revokeSuccessorAndEnvelope(successor._id, null);
      await Delivery.deleteMany({ successorId: successor._id });
    }
  }
}

module.exports = {
  issueAccessToken,
  verifyAccessToken,
  createInitialSession,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeFamily,
  revokeAllForUser,
  markDelivered,
  reconcileAbandonedRotations,
};

const { isDeepStrictEqual } = require('node:util');

const User = require('../models/user.model');
const RefreshToken = require('../models/refreshToken.model');
const RefreshTokenDelivery = require('../models/refreshTokenDelivery.model');
const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const Invitation = require('../models/invitation.model');
const AuditLog = require('../models/auditLog.model');
const PlatformAdmin = require('../models/platformAdmin.model');
const PlatformAuditLog = require('../models/platformAuditLog.model');
const TechnicianProfile = require('../models/technicianProfile.model');
const AdminJoinRequest = require('../models/adminJoinRequest.model');
const Issue = require('../models/issue.model');
const IssueComment = require('../models/issueComment.model');

const CRITICAL_INDEX_SPECS = Object.freeze([
  {
    model: User,
    specs: [
      { keys: { email: 1 }, options: { unique: true } },
      {
        keys: { phone: 1 },
        options: { unique: true, partialFilterExpression: { phone: { $type: 'string' } } },
      },
      { keys: { createdAt: 1 }, options: {} },
    ],
  },
  {
    model: RefreshToken,
    specs: [
      { keys: { tokenHash: 1 }, options: { unique: true } },
      { keys: { familyId: 1 }, options: {} },
      { keys: { userId: 1, familyId: 1 }, options: {} },
      { keys: { userId: 1 }, options: {} },
      { keys: { expiresAt: 1 }, options: {} },
      { keys: { purgeAt: 1 }, options: { expireAfterSeconds: 0 } },
      {
        keys: { parentId: 1 },
        options: {
          unique: true,
          partialFilterExpression: { parentId: { $type: 'objectId' } },
        },
      },
    ],
  },
  {
    model: RefreshTokenDelivery,
    specs: [
      { keys: { familyId: 1 }, options: {} },
      { keys: { parentId: 1 }, options: { unique: true } },
      { keys: { successorId: 1 }, options: { unique: true } },
      { keys: { purgeAt: 1 }, options: { expireAfterSeconds: 0 } },
    ],
  },
  {
    model: Organization,
    specs: [
      { keys: { slug: 1 }, options: { unique: true } },
      { keys: { status: 1 }, options: {} },
      { keys: { createdBy: 1 }, options: {} },
      { keys: { visibility: 1, status: 1 }, options: {} },
      { keys: { city: 1, state: 1, visibility: 1 }, options: {} },
    ],
  },
  {
    model: Membership,
    specs: [
      { keys: { organizationId: 1, userId: 1 }, options: { unique: true } },
      { keys: { organizationId: 1, role: 1, status: 1 }, options: {} },
      { keys: { userId: 1, status: 1 }, options: {} },
      {
        keys: { organizationId: 1 },
        options: {
          unique: true,
          partialFilterExpression: { role: 'OWNER', status: 'ACTIVE' },
        },
      },
    ],
  },
  {
    model: Invitation,
    specs: [
      { keys: { tokenHash: 1 }, options: { unique: true } },
      {
        keys: { organizationId: 1, invitedEmail: 1 },
        options: { unique: true, partialFilterExpression: { status: 'PENDING' } },
      },
      { keys: { organizationId: 1, status: 1, createdAt: 1 }, options: {} },
      { keys: { expiresAt: 1 }, options: {} },
    ],
  },
  {
    model: AuditLog,
    specs: [
      { keys: { organizationId: 1, createdAt: 1 }, options: {} },
      { keys: { actorId: 1, createdAt: 1 }, options: {} },
      { keys: { action: 1 }, options: {} },
    ],
  },
  {
    model: PlatformAdmin,
    specs: [
      { keys: { userId: 1 }, options: { unique: true } },
      { keys: { status: 1 }, options: {} },
    ],
  },
  {
    model: PlatformAuditLog,
    specs: [
      { keys: { actorId: 1, createdAt: -1 }, options: {} },
      { keys: { action: 1, createdAt: -1 }, options: {} },
      { keys: { targetType: 1, targetId: 1 }, options: {} },
    ],
  },
  {
    model: TechnicianProfile,
    specs: [
      { keys: { userId: 1 }, options: { unique: true } },
      { keys: { verificationStatus: 1, availability: 1 }, options: {} },
      { keys: { specializations: 1 }, options: {} },
      { keys: { serviceAreas: 1 }, options: {} },
    ],
  },
  {
    model: AdminJoinRequest,
    specs: [
      {
        keys: { organizationId: 1, userId: 1 },
        options: { unique: true, partialFilterExpression: { status: 'PENDING' } },
      },
      { keys: { organizationId: 1, status: 1, createdAt: -1 }, options: {} },
      { keys: { userId: 1, status: 1 }, options: {} },
    ],
  },
  {
    model: Issue,
    specs: [
      { keys: { organizationId: 1, issueNumber: 1 }, options: { unique: true } },
      { keys: { organizationId: 1, status: 1, createdAt: -1 }, options: {} },
      { keys: { organizationId: 1, reporterId: 1, createdAt: -1 }, options: {} },
      { keys: { organizationId: 1, assignedTechnicianId: 1 }, options: {} },
      { keys: { organizationId: 1, category: 1 }, options: {} },
      { keys: { organizationId: 1, priority: 1 }, options: {} },
      { keys: { organizationId: 1, deletedAt: -1 }, options: {} },
    ],
  },
  {
    model: IssueComment,
    specs: [
      { keys: { organizationId: 1, issueId: 1, createdAt: 1 }, options: {} },
      { keys: { issueId: 1, createdAt: 1 }, options: {} },
      { keys: { organizationId: 1, createdAt: 1 }, options: {} },
    ],
  },
]);

function describeKeys(keys) {
  return Object.entries(keys)
    .map(([field, direction]) => `${field}:${direction}`)
    .join(', ');
}

function sameKeys(actual, expected) {
  const actualEntries = Object.entries(actual || {});
  const expectedEntries = Object.entries(expected);

  return (
    actualEntries.length === expectedEntries.length &&
    actualEntries.every(
      ([field, direction], index) =>
        expectedEntries[index][0] === field && expectedEntries[index][1] === direction,
    )
  );
}

function findIndex(definedIndexes, keys) {
  return definedIndexes.find((index) => sameKeys(index.key, keys));
}

function optionsMatch(definedIndex, expectedOptions = {}) {
  const actualUnique = definedIndex.unique === true;
  const expectedUnique = expectedOptions.unique === true;
  if (actualUnique !== expectedUnique) return false;

  const actualPartial = definedIndex.partialFilterExpression;
  const expectedPartial = expectedOptions.partialFilterExpression;
  if (expectedPartial !== undefined) {
    if (!isDeepStrictEqual(actualPartial, expectedPartial)) return false;
  } else if (actualPartial !== undefined) {
    return false;
  }

  const actualTtl = definedIndex.expireAfterSeconds;
  const expectedTtl = expectedOptions.expireAfterSeconds;
  if (expectedTtl !== undefined) {
    if (actualTtl !== expectedTtl) return false;
  } else if (actualTtl !== undefined) {
    return false;
  }

  return true;
}

function verifyCriticalIndexes(model, specs, definedIndexes) {
  for (const spec of specs) {
    const definedIndex = findIndex(definedIndexes, spec.keys);
    const label = `${model.modelName}.${describeKeys(spec.keys)}`;

    if (!definedIndex) {
      throw new Error(`Missing critical index: ${label}`);
    }
    if (!optionsMatch(definedIndex, spec.options)) {
      throw new Error(`Critical index options do not match for: ${label}`);
    }
  }

  return true;
}

async function ensureCriticalIndexes(logger) {
  const summary = [];

  for (const entry of CRITICAL_INDEX_SPECS) {
    const { model, specs } = entry;
    let existingIndexes;

    try {
      existingIndexes = await model.collection.indexes();
    } catch (error) {
      // A fresh database has no collection yet; treat that as no existing indexes.
      if (error?.code === 26 || error?.codeName === 'NamespaceNotFound') {
        existingIndexes = [];
      } else {
        throw new Error(`Could not read indexes for ${model.modelName}: ${error.message}`);
      }
    }

    for (const spec of specs) {
      const existing = findIndex(existingIndexes, spec.keys);
      if (existing && !optionsMatch(existing, spec.options)) {
        throw new Error(
          `Conflicting existing index for ${model.modelName}.${describeKeys(spec.keys)}; refusing to drop or replace it`,
        );
      }
    }

    try {
      // ensureIndexes() without internal _automatic options always creates declared
      // indexes, even when mongoose autoIndex is disabled.
      await model.ensureIndexes();
    } catch (error) {
      throw new Error(`Could not create indexes for ${model.modelName}: ${error.message}`);
    }

    try {
      const verifiedIndexes = await model.collection.indexes();
      verifyCriticalIndexes(model, specs, verifiedIndexes);
      summary.push({ model: model.modelName, verified: specs.length });
      logger?.info({ model: model.modelName, indexes: specs.length }, 'critical indexes verified');
    } catch (error) {
      throw new Error(`Index verification failed for ${model.modelName}: ${error.message}`);
    }
  }

  return summary;
}

module.exports = {
  CRITICAL_INDEX_SPECS,
  describeKeys,
  findIndex,
  sameKeys,
  optionsMatch,
  verifyCriticalIndexes,
  ensureCriticalIndexes,
};

const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const AuditLog = require('../models/auditLog.model');
const { AppError } = require('../utils/AppError');
const { generateOrganizationSlug } = require('../utils/slug');
const { generateJoinCode, hashJoinCode, verifyJoinCode } = require('../utils/joinCode');
const { withTransaction } = require('../utils/withTransaction');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');
const auditService = require('./audit.service');

const MAX_SLUG_ATTEMPTS = 5;

function isSlugConflict(error) {
  return Boolean(
    error?.code === 11000 && error?.keyPattern && Object.hasOwn(error.keyPattern, 'slug'),
  );
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function createOrganizationInSession(payload, userId, requestId, session) {
  const {
    name,
    type = 'other',
    description = '',
    address = '',
    city = '',
    state = '',
    pinCode = '',
    visibility = 'PRIVATE',
    joining = {},
  } = payload;

  const directJoiningEnabled = Boolean(joining.directJoiningEnabled);
  const requireJoinCode = Boolean(joining.requireJoinCode);
  let rawJoinCode = null;
  let joinCodeHash = null;
  let joinCodeRotatedAt = null;

  if (requireJoinCode) {
    rawJoinCode = generateJoinCode();
    joinCodeHash = hashJoinCode(rawJoinCode);
    joinCodeRotatedAt = new Date();
  }

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    const slug = generateOrganizationSlug(name);

    try {
      const [organization] = await Organization.create(
        [
          {
            name,
            slug,
            type,
            description,
            address,
            city,
            state,
            pinCode,
            visibility,
            joining: {
              directJoiningEnabled,
              requireJoinCode,
              joinCodeHash,
              joinCodeRotatedAt,
            },
            createdBy: userId,
            status: 'ACTIVE',
          },
        ],
        { session },
      );

      const [membership] = await Membership.create(
        [
          {
            organizationId: organization._id,
            userId,
            role: 'OWNER',
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
        ],
        { session },
      );

      await auditService.record({
        organizationId: organization._id,
        actorId: userId,
        action: 'organization.created',
        targetType: 'Organization',
        targetId: organization._id,
        metadata: { slug, visibility, type },
        requestId,
        session,
      });

      return {
        organization: organization.toPublic(),
        membership: membership.toPublic(),
        ...(rawJoinCode ? { joinCode: rawJoinCode } : {}),
      };
    } catch (error) {
      if (isSlugConflict(error) && attempt < MAX_SLUG_ATTEMPTS - 1) continue;
      if (isSlugConflict(error)) {
        throw new AppError(409, 'CONFLICT', 'Could not generate a unique organization slug');
      }
      throw error;
    }
  }

  throw new AppError(409, 'CONFLICT', 'Could not generate a unique organization slug');
}

async function createOrganization(payload, userId, requestId = null) {
  return withTransaction((session) =>
    createOrganizationInSession(payload, userId, requestId, session),
  );
}

async function listOrganizations(userId, { page = 1, limit = 20 } = {}) {
  const memberships = await Membership.find({ userId, status: 'ACTIVE' })
    .select('organizationId')
    .lean();
  const organizationIds = memberships.map((entry) => entry.organizationId);
  const filter = { _id: { $in: organizationIds }, status: 'ACTIVE' };

  const total = await Organization.countDocuments(filter);
  const organizations = await Organization.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: organizations.map((organization) => organization.toPublic()),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function discoverPublicOrganizations({ q, type, city, state, page = 1, limit = 20 } = {}) {
  const filter = { status: 'ACTIVE', visibility: 'PUBLIC' };
  if (type) filter.type = type;
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (state) filter.state = new RegExp(`^${escapeRegex(state)}$`, 'i');
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { city: pattern }, { state: pattern }];
  }

  const total = await Organization.countDocuments(filter);
  const organizations = await Organization.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: organizations.map((organization) => organization.toPublic()),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

function getOrganization(context) {
  return context.organization.toPublic();
}

async function updateOrganization(context, changes, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER', 'ADMIN']);

  return withTransaction(async (session) => {
    const organization = await Organization.findOne({
      _id: context.organization._id,
      status: 'ACTIVE',
    }).session(session);
    if (!organization) {
      throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
    }

    const changedFields = Object.keys(changes);
    for (const field of ['name', 'type', 'description', 'address', 'city', 'state', 'pinCode']) {
      if (changes[field] !== undefined) organization[field] = changes[field];
    }
    await organization.save({ session });

    await auditService.record({
      organizationId: organization._id,
      actorId,
      action: 'organization.updated',
      targetType: 'Organization',
      targetId: organization._id,
      metadata: { changedFields },
      requestId,
      session,
    });

    return organization.toPublic();
  });
}

async function updateJoiningSettings(context, changes, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  return withTransaction(async (session) => {
    const organization = await Organization.findOne({
      _id: context.organization._id,
      status: 'ACTIVE',
    })
      .select('+joining.joinCodeHash')
      .session(session);
    if (!organization) {
      throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
    }

    const nextVisibility = changes.visibility ?? organization.visibility;
    const nextDirect =
      changes.directJoiningEnabled ?? Boolean(organization.joining?.directJoiningEnabled);
    const nextRequireCode =
      changes.requireJoinCode ?? Boolean(organization.joining?.requireJoinCode);

    if (nextRequireCode && !nextDirect) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'requireJoinCode requires directJoiningEnabled to be true',
      );
    }
    if (nextVisibility === 'PRIVATE' && nextDirect && !nextRequireCode) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'PRIVATE organizations cannot allow code-free direct joining',
      );
    }

    let rawJoinCode = null;
    organization.visibility = nextVisibility;
    organization.joining = organization.joining || {};
    organization.joining.directJoiningEnabled = nextDirect;
    organization.joining.requireJoinCode = nextRequireCode;

    if (nextRequireCode && !organization.joining.joinCodeHash) {
      rawJoinCode = generateJoinCode();
      organization.joining.joinCodeHash = hashJoinCode(rawJoinCode);
      organization.joining.joinCodeRotatedAt = new Date();
    } else if (!nextRequireCode) {
      organization.joining.joinCodeHash = null;
      organization.joining.joinCodeRotatedAt = null;
    }

    await organization.save({ session });

    await auditService.record({
      organizationId: organization._id,
      actorId,
      action: 'organization.joining_updated',
      targetType: 'Organization',
      targetId: organization._id,
      metadata: {
        visibility: nextVisibility,
        directJoiningEnabled: nextDirect,
        requireJoinCode: nextRequireCode,
      },
      requestId,
      session,
    });

    return {
      organization: organization.toPublic(),
      ...(rawJoinCode ? { joinCode: rawJoinCode } : {}),
    };
  });
}

async function rotateJoinCode(context, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  return withTransaction(async (session) => {
    const organization = await Organization.findOne({
      _id: context.organization._id,
      status: 'ACTIVE',
    })
      .select('+joining.joinCodeHash')
      .session(session);
    if (!organization) {
      throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
    }
    if (!organization.joining?.directJoiningEnabled) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        'Enable direct joining before generating or rotating a join code',
      );
    }

    const rawJoinCode = generateJoinCode();
    organization.joining.requireJoinCode = true;
    organization.joining.joinCodeHash = hashJoinCode(rawJoinCode);
    organization.joining.joinCodeRotatedAt = new Date();
    await organization.save({ session });

    await auditService.record({
      organizationId: organization._id,
      actorId,
      action: 'organization.join_code_rotated',
      targetType: 'Organization',
      targetId: organization._id,
      metadata: {},
      requestId,
      session,
    });

    return {
      organization: organization.toPublic(),
      joinCode: rawJoinCode,
    };
  });
}

async function joinOrganizationInSession(organizationId, { joinCode }, userId, requestId, session) {
  const organization = await Organization.findById(organizationId)
    .select('+joining.joinCodeHash')
    .session(session);
  if (!organization) {
    throw new AppError(404, 'NOT_FOUND', 'Organization not found');
  }
  if (organization.status !== 'ACTIVE') {
    throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
  }

  const directEnabled = Boolean(organization.joining?.directJoiningEnabled);
  const requireCode = Boolean(organization.joining?.requireJoinCode);

  if (!directEnabled || (organization.visibility === 'PRIVATE' && !requireCode)) {
    throw new AppError(
      403,
      'JOIN_NOT_ALLOWED',
      'Direct joining is not enabled for this organization',
    );
  }

  if (requireCode && !verifyJoinCode(joinCode, organization.joining?.joinCodeHash)) {
    throw new AppError(403, 'JOIN_CODE_INVALID', 'Invalid or missing join code');
  }

  const existing = await Membership.findOne({ organizationId, userId }).session(session);
  if (existing && existing.status === 'ACTIVE') {
    throw new AppError(409, 'CONFLICT', 'You are already an active member of this organization');
  }

  let membership;
  let action = 'membership.joined';
  if (existing && existing.status === 'REMOVED') {
    existing.status = 'ACTIVE';
    existing.role = 'REPORTER';
    existing.joinedAt = new Date();
    existing.removedAt = null;
    membership = await existing.save({ session });
    action = 'membership.reactivated';
  } else {
    [membership] = await Membership.create(
      [
        {
          organizationId,
          userId,
          role: 'REPORTER',
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
      ],
      { session },
    );
  }

  await auditService.record({
    organizationId,
    actorId: userId,
    action,
    targetType: 'Membership',
    targetId: membership._id,
    metadata: { role: 'REPORTER', via: requireCode ? 'join_code' : 'direct_join' },
    requestId,
    session,
  });

  return {
    organization: organization.toPublic(),
    membership: membership.toPublic(),
  };
}

async function joinOrganization(organizationId, payload, userId, requestId = null) {
  return withTransaction((session) =>
    joinOrganizationInSession(organizationId, payload, userId, requestId, session),
  );
}

async function archiveOrganization(context, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  return withTransaction(async (session) => {
    const organization = await Organization.findOne({
      _id: context.organization._id,
      status: 'ACTIVE',
    }).session(session);
    if (!organization) {
      throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
    }

    organization.status = 'ARCHIVED';
    await organization.save({ session });

    await auditService.record({
      organizationId: organization._id,
      actorId,
      action: 'organization.archived',
      targetType: 'Organization',
      targetId: organization._id,
      metadata: {},
      requestId,
      session,
    });

    return organization.toPublic();
  });
}

async function listAuditLogs(context, { page = 1, limit = 20 } = {}) {
  assertOrganizationRole(context, ['OWNER']);
  const filter = { organizationId: context.organization._id };
  const total = await AuditLog.countDocuments(filter);
  const items = await AuditLog.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return {
    items: items.map((entry) => ({
      id: entry._id.toString(),
      organizationId: entry.organizationId.toString(),
      actorId: entry.actorId.toString(),
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId.toString(),
      metadata: entry.metadata,
      requestId: entry.requestId,
      createdAt: entry.createdAt,
    })),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

module.exports = {
  createOrganizationInSession,
  createOrganization,
  listOrganizations,
  discoverPublicOrganizations,
  getOrganization,
  updateOrganization,
  updateJoiningSettings,
  rotateJoinCode,
  joinOrganizationInSession,
  joinOrganization,
  archiveOrganization,
  listAuditLogs,
};

const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const AdminJoinRequest = require('../models/adminJoinRequest.model');
const { AppError } = require('../utils/AppError');
const { withTransaction } = require('../utils/withTransaction');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');
const auditService = require('./audit.service');

function isDuplicateKeyError(error) {
  return Boolean(error?.code === 11000);
}

async function createAdminJoinRequestInSession(
  organizationId,
  userId,
  reason = '',
  requestId = null,
  session,
) {
  const organization = await Organization.findById(organizationId)
    .select('status')
    .session(session);
  if (!organization) {
    throw new AppError(404, 'NOT_FOUND', 'Organization not found');
  }
  if (organization.status !== 'ACTIVE') {
    throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
  }

  const existingMembership = await Membership.findOne({
    organizationId,
    userId,
    status: 'ACTIVE',
  })
    .select('role')
    .session(session);
  if (existingMembership && ['OWNER', 'ADMIN'].includes(existingMembership.role)) {
    throw new AppError(409, 'CONFLICT', 'You already hold OWNER or ADMIN privileges');
  }

  const [joinRequest] = await AdminJoinRequest.create(
    [
      {
        organizationId,
        userId,
        reason,
        status: 'PENDING',
      },
    ],
    { session },
  );

  await auditService.record({
    organizationId,
    actorId: userId,
    action: 'admin_request.created',
    targetType: 'AdminJoinRequest',
    targetId: joinRequest._id,
    metadata: {},
    requestId,
    session,
  });

  return joinRequest.toPublic();
}

async function createAdminJoinRequest(organizationId, userId, { reason = '' }, requestId = null) {
  try {
    return await withTransaction((session) =>
      createAdminJoinRequestInSession(organizationId, userId, reason, requestId, session),
    );
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, 'CONFLICT', 'A pending admin request already exists');
    }
    throw error;
  }
}

async function listOrganizationAdminRequests(context, { status, page = 1, limit = 20 } = {}) {
  assertOrganizationRole(context, ['OWNER']);
  const filter = { organizationId: context.organization._id };
  if (status) filter.status = status;

  const total = await AdminJoinRequest.countDocuments(filter);
  const requests = await AdminJoinRequest.find(filter)
    .populate('userId', 'name email phone status')
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: requests.map((item) => ({
      ...item.toPublic(),
      userId: item.userId?._id ? item.userId._id.toString() : item.userId.toString(),
      user: item.userId?._id
        ? {
            id: item.userId._id.toString(),
            name: item.userId.name,
            email: item.userId.email,
            phone: item.userId.phone ?? null,
            status: item.userId.status,
          }
        : null,
    })),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function listMyAdminJoinRequests(userId, { page = 1, limit = 20 } = {}) {
  const filter = { userId };
  const total = await AdminJoinRequest.countDocuments(filter);
  const requests = await AdminJoinRequest.find(filter)
    .populate('organizationId', 'name slug type city state')
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: requests.map((item) => ({
      ...item.toPublic(),
      organizationId: item.organizationId?._id
        ? item.organizationId._id.toString()
        : item.organizationId.toString(),
      organization: item.organizationId?._id
        ? {
            id: item.organizationId._id.toString(),
            name: item.organizationId.name,
            slug: item.organizationId.slug,
            type: item.organizationId.type,
            city: item.organizationId.city,
            state: item.organizationId.state,
          }
        : null,
    })),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function approveAdminJoinRequest(
  context,
  targetRequestId,
  actorId,
  { reviewNote = '' } = {},
  requestId = null,
) {
  assertOrganizationRole(context, ['OWNER']);
  const organizationId = context.organization._id;
  const now = new Date();

  return withTransaction(async (session) => {
    const approved = await AdminJoinRequest.findOneAndUpdate(
      {
        _id: targetRequestId,
        organizationId,
        status: 'PENDING',
      },
      {
        $set: {
          status: 'APPROVED',
          reviewedBy: actorId,
          reviewedAt: now,
          reviewNote,
        },
      },
      { returnDocument: 'after', session },
    );

    if (!approved) {
      throw new AppError(409, 'CONFLICT', 'Only pending admin requests can be approved');
    }

    if (String(approved.userId) === String(actorId)) {
      throw new AppError(403, 'FORBIDDEN', 'Users cannot approve their own admin request');
    }

    const existingMembership = await Membership.findOne({
      organizationId,
      userId: approved.userId,
    }).session(session);

    let membership;
    if (existingMembership) {
      if (existingMembership.role === 'OWNER' && existingMembership.status === 'ACTIVE') {
        throw new AppError(409, 'CONFLICT', 'Target user is already the active OWNER');
      }
      existingMembership.role = 'ADMIN';
      existingMembership.status = 'ACTIVE';
      existingMembership.removedAt = null;
      if (!existingMembership.joinedAt) existingMembership.joinedAt = now;
      membership = await existingMembership.save({ session });
    } else {
      [membership] = await Membership.create(
        [
          {
            organizationId,
            userId: approved.userId,
            role: 'ADMIN',
            status: 'ACTIVE',
            joinedAt: now,
          },
        ],
        { session },
      );
    }

    await auditService.record({
      organizationId,
      actorId,
      action: 'admin_request.approved',
      targetType: 'AdminJoinRequest',
      targetId: approved._id,
      metadata: { userId: approved.userId.toString(), membershipId: membership._id.toString() },
      requestId,
      session,
    });

    return {
      request: approved.toPublic(),
      membership: membership.toPublic(),
    };
  });
}

async function rejectAdminJoinRequest(
  context,
  targetRequestId,
  actorId,
  { reviewNote = '' } = {},
  requestId = null,
) {
  assertOrganizationRole(context, ['OWNER']);
  const organizationId = context.organization._id;
  const now = new Date();

  return withTransaction(async (session) => {
    const rejected = await AdminJoinRequest.findOneAndUpdate(
      {
        _id: targetRequestId,
        organizationId,
        status: 'PENDING',
      },
      {
        $set: {
          status: 'REJECTED',
          reviewedBy: actorId,
          reviewedAt: now,
          reviewNote,
        },
      },
      { returnDocument: 'after', session },
    );

    if (!rejected) {
      throw new AppError(409, 'CONFLICT', 'Only pending admin requests can be rejected');
    }

    if (String(rejected.userId) === String(actorId)) {
      throw new AppError(403, 'FORBIDDEN', 'Users cannot reject their own admin request');
    }

    await auditService.record({
      organizationId,
      actorId,
      action: 'admin_request.rejected',
      targetType: 'AdminJoinRequest',
      targetId: rejected._id,
      metadata: { userId: rejected.userId.toString() },
      requestId,
      session,
    });

    return rejected.toPublic();
  });
}

async function cancelAdminJoinRequest(targetRequestId, userId, requestId = null) {
  const now = new Date();

  return withTransaction(async (session) => {
    const existing = await AdminJoinRequest.findById(targetRequestId).session(session);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Admin join request not found');
    }
    if (String(existing.userId) !== String(userId)) {
      throw new AppError(403, 'FORBIDDEN', 'Only the requester can cancel this request');
    }

    const cancelled = await AdminJoinRequest.findOneAndUpdate(
      {
        _id: targetRequestId,
        userId,
        status: 'PENDING',
      },
      {
        $set: {
          status: 'CANCELLED',
          reviewedAt: now,
        },
      },
      { returnDocument: 'after', session },
    );

    if (!cancelled) {
      throw new AppError(409, 'CONFLICT', 'Only pending admin requests can be cancelled');
    }

    await auditService.record({
      organizationId: cancelled.organizationId,
      actorId: userId,
      action: 'admin_request.cancelled',
      targetType: 'AdminJoinRequest',
      targetId: cancelled._id,
      metadata: {},
      requestId,
      session,
    });

    return cancelled.toPublic();
  });
}

module.exports = {
  createAdminJoinRequestInSession,
  createAdminJoinRequest,
  listOrganizationAdminRequests,
  listMyAdminJoinRequests,
  approveAdminJoinRequest,
  rejectAdminJoinRequest,
  cancelAdminJoinRequest,
};

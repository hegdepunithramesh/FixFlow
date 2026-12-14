const { randomUUID } = require('node:crypto');

const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const User = require('../models/user.model');
const { AppError } = require('../utils/AppError');
const { TRANSFER_LOCK_MS } = require('../config/constants');
const { withTransaction } = require('../utils/withTransaction');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');
const auditService = require('./audit.service');

async function listActiveMembers(context, { page = 1, limit = 20 } = {}) {
  const organizationId = context.organization._id;
  const filter = { organizationId, status: 'ACTIVE' };
  const total = await Membership.countDocuments(filter);
  const memberships = await Membership.find(filter)
    .populate('userId', 'name email avatarUrl status')
    .sort({ joinedAt: 1, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: memberships.map((membership) => ({
      ...membership.toPublic(),
      user: membership.userId
        ? {
            id: membership.userId._id.toString(),
            name: membership.userId.name,
            email: membership.userId.email,
            avatarUrl: membership.userId.avatarUrl,
            status: membership.userId.status,
          }
        : null,
    })),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function changeRole(context, targetUserId, role, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER', 'ADMIN']);

  const organizationId = context.organization._id;
  if (role === 'OWNER') {
    throw new AppError(403, 'FORBIDDEN', 'OWNER can only be changed by ownership transfer');
  }
  if (context.role === 'ADMIN' && role !== 'REPORTER') {
    throw new AppError(403, 'FORBIDDEN', 'ADMIN can only assign REPORTER role');
  }

  return withTransaction(async (session) => {
    const target = await Membership.findOne({
      organizationId,
      userId: targetUserId,
      status: 'ACTIVE',
    }).session(session);
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Member not found');
    }
    if (target.role === 'OWNER') {
      throw new AppError(403, 'FORBIDDEN', 'OWNER cannot be demoted through role change');
    }
    if (context.role === 'ADMIN' && target.role === 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'ADMIN cannot modify another ADMIN');
    }

    const previousRole = target.role;
    target.role = role;
    await target.save({ session });

    await auditService.record({
      organizationId,
      actorId,
      action: 'membership.role_changed',
      targetType: 'Membership',
      targetId: target._id,
      metadata: { userId: targetUserId, from: previousRole, to: role },
      requestId,
      session,
    });

    return target.toPublic();
  });
}

async function removeMember(context, targetUserId, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER', 'ADMIN']);

  const organizationId = context.organization._id;

  return withTransaction(async (session) => {
    const target = await Membership.findOne({
      organizationId,
      userId: targetUserId,
      status: 'ACTIVE',
    }).session(session);
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Member not found');
    }
    if (target.role === 'OWNER') {
      const ownerCount = await Membership.countDocuments({
        organizationId,
        role: 'OWNER',
        status: 'ACTIVE',
      }).session(session);
      if (ownerCount <= 1) {
        throw new AppError(409, 'LAST_OWNER', 'The last active OWNER cannot be removed');
      }
      throw new AppError(403, 'FORBIDDEN', 'OWNER cannot be removed through member management');
    }
    if (context.role === 'ADMIN' && target.role === 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'ADMIN cannot remove another ADMIN');
    }

    target.status = 'REMOVED';
    target.removedAt = new Date();
    await target.save({ session });

    await auditService.record({
      organizationId,
      actorId,
      action: 'membership.removed',
      targetType: 'Membership',
      targetId: target._id,
      metadata: { userId: targetUserId, role: target.role },
      requestId,
      session,
    });

    return target.toPublic();
  });
}

async function transferOwnership(context, newOwnerUserId, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  const organizationId = context.organization._id;
  const now = new Date();
  const lockId = randomUUID();

  return withTransaction(async (session) => {
    const locked = await Organization.findOneAndUpdate(
      {
        _id: organizationId,
        status: 'ACTIVE',
        $or: [
          { transferLockId: null },
          { transferLockAt: { $lt: new Date(now.getTime() - TRANSFER_LOCK_MS) } },
        ],
      },
      { $set: { transferLockId: lockId, transferLockAt: now } },
      { returnDocument: 'after', session },
    );
    if (!locked) {
      throw new AppError(409, 'CONFLICT', 'Ownership transfer is already in progress');
    }

    if (String(newOwnerUserId) === String(actorId)) {
      throw new AppError(400, 'BAD_REQUEST', 'Caller is already the OWNER');
    }

    const target = await Membership.findOne({
      organizationId,
      userId: newOwnerUserId,
      status: 'ACTIVE',
    }).session(session);
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'New owner must be an active member');
    }

    const targetUser = await User.findById(newOwnerUserId).select('status').session(session);
    if (!targetUser || targetUser.status !== 'active') {
      throw new AppError(409, 'CONFLICT', 'New owner must have an active account');
    }

    const currentOwner = await Membership.findOne({
      organizationId,
      userId: actorId,
      role: 'OWNER',
      status: 'ACTIVE',
    }).session(session);
    if (!currentOwner) {
      throw new AppError(403, 'FORBIDDEN', 'Only the current OWNER can transfer ownership');
    }

    currentOwner.role = 'ADMIN';
    await currentOwner.save({ session });

    target.role = 'OWNER';
    await target.save({ session });

    await Organization.updateOne(
      { _id: organizationId, transferLockId: lockId },
      { $set: { transferLockId: null, transferLockAt: null } },
      { session },
    );

    await auditService.record({
      organizationId,
      actorId,
      action: 'ownership.transferred',
      targetType: 'Organization',
      targetId: organizationId,
      metadata: { previousOwnerId: actorId, newOwnerId: String(newOwnerUserId) },
      requestId,
      session,
    });

    return {
      previousOwner: currentOwner.toPublic(),
      newOwner: target.toPublic(),
    };
  });
}

module.exports = {
  listActiveMembers,
  changeRole,
  removeMember,
  transferOwnership,
};

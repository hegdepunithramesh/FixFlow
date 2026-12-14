const crypto = require('node:crypto');

const User = require('../models/user.model');
const Organization = require('../models/organization.model');
const Membership = require('../models/membership.model');
const Invitation = require('../models/invitation.model');
const { AppError } = require('../utils/AppError');
const { hashOpaqueToken } = require('../utils/tokenCrypto');
const { INVITATION_TTL_MS, INVITABLE_ROLES } = require('../config/constants');
const { withTransaction } = require('../utils/withTransaction');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');
const auditService = require('./audit.service');

function invalidInvitation() {
  return new AppError(400, 'INVITATION_INVALID', 'Invalid invitation token');
}

function isDuplicateKeyError(error) {
  return Boolean(error?.code === 11000);
}

async function expireStalePending(organizationId, invitedEmail, session) {
  await Invitation.updateMany(
    {
      organizationId,
      invitedEmail,
      status: 'PENDING',
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: 'EXPIRED' } },
    { session },
  );
}

async function createInvitation(context, { email, role }, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  const organizationId = context.organization._id;
  if (!INVITABLE_ROLES.includes(role)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'OWNER cannot be an invitation role');
  }

  try {
    return await withTransaction(async (session) => {
      await expireStalePending(organizationId, email, session);

      const existingUser = await User.findOne({ email }).select('_id').session(session);
      if (existingUser) {
        const activeMembership = await Membership.findOne({
          organizationId,
          userId: existingUser._id,
          status: 'ACTIVE',
        })
          .select('_id')
          .session(session);
        if (activeMembership) {
          throw new AppError(409, 'CONFLICT', 'User is already an active member');
        }
      }

      const token = crypto.randomBytes(32).toString('base64url');
      const tokenHash = hashOpaqueToken(token);
      const [invitation] = await Invitation.create(
        [
          {
            organizationId,
            invitedEmail: email,
            invitedBy: actorId,
            intendedRole: role,
            status: 'PENDING',
            tokenHash,
            expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
          },
        ],
        { session },
      );

      await auditService.record({
        organizationId,
        actorId,
        action: 'invitation.created',
        targetType: 'Invitation',
        targetId: invitation._id,
        metadata: { invitedEmail: email, role },
        requestId,
        session,
      });

      return { invitation: invitation.toPublic(), token };
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, 'CONFLICT', 'A pending invitation already exists for this email');
    }
    throw error;
  }
}

async function listInvitations(context, { page = 1, limit = 20 } = {}) {
  assertOrganizationRole(context, ['OWNER']);

  const organizationId = context.organization._id;
  const total = await Invitation.countDocuments({ organizationId });
  const invitations = await Invitation.find({ organizationId })
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: invitations.map((invitation) => invitation.toPublic()),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function revokeInvitation(context, invitationId, actorId, requestId = null) {
  assertOrganizationRole(context, ['OWNER']);

  const organizationId = context.organization._id;
  const now = new Date();

  return withTransaction(async (session) => {
    const revoked = await Invitation.findOneAndUpdate(
      {
        _id: invitationId,
        organizationId,
        status: 'PENDING',
        expiresAt: { $gt: now },
      },
      { $set: { status: 'REVOKED', revokedAt: now } },
      { returnDocument: 'after', session },
    );
    if (!revoked) {
      throw new AppError(409, 'CONFLICT', 'Only pending, unexpired invitations can be revoked');
    }

    await auditService.record({
      organizationId,
      actorId,
      action: 'invitation.revoked',
      targetType: 'Invitation',
      targetId: revoked._id,
      metadata: { invitedEmail: revoked.invitedEmail },
      requestId,
      session,
    });

    return revoked.toPublic();
  });
}

async function loadAcceptableInvitation(rawToken, actorUserId) {
  const tokenHash = hashOpaqueToken(rawToken);
  const invitation = await Invitation.findOne({ tokenHash });
  if (!invitation) throw invalidInvitation();

  const user = await User.findById(actorUserId).select('email');
  if (!user || user.email !== invitation.invitedEmail) {
    throw new AppError(403, 'FORBIDDEN', 'Invitation email does not match authenticated user');
  }

  const now = new Date();
  if (invitation.expiresAt <= now) {
    throw new AppError(409, 'CONFLICT', 'Invitation has expired');
  }
  if (invitation.status !== 'PENDING') {
    throw new AppError(409, 'CONFLICT', 'Invitation is no longer pending');
  }

  const organization = await Organization.findById(invitation.organizationId).select('status');
  if (!organization || organization.status !== 'ACTIVE') {
    throw new AppError(409, 'ORGANIZATION_ARCHIVED', 'Organization is archived');
  }

  return invitation;
}

async function acceptInvitation(rawToken, actorUserId, requestId = null) {
  const invitation = await loadAcceptableInvitation(rawToken, actorUserId);
  const organizationId = invitation.organizationId;

  return withTransaction(async (session) => {
    const now = new Date();
    const claimed = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        organizationId,
        status: 'PENDING',
        expiresAt: { $gt: now },
      },
      { $set: { status: 'ACCEPTED', acceptedAt: now, acceptedBy: actorUserId } },
      { returnDocument: 'after', session },
    );
    if (!claimed) {
      throw new AppError(409, 'CONFLICT', 'Invitation is no longer pending');
    }

    const activeMembership = await Membership.findOne({
      organizationId,
      userId: actorUserId,
      status: 'ACTIVE',
    })
      .select('_id')
      .session(session);
    if (activeMembership) {
      throw new AppError(409, 'CONFLICT', 'User is already an active member');
    }

    let membership = await Membership.findOne({
      organizationId,
      userId: actorUserId,
      status: 'REMOVED',
    }).session(session);
    let action;

    if (membership) {
      membership.status = 'ACTIVE';
      membership.role = claimed.intendedRole;
      membership.removedAt = null;
      membership.joinedAt = now;
      await membership.save({ session });
      action = 'membership.reactivated';
    } else {
      [membership] = await Membership.create(
        [
          {
            organizationId,
            userId: actorUserId,
            role: claimed.intendedRole,
            status: 'ACTIVE',
            joinedAt: now,
          },
        ],
        { session },
      );
      action = 'membership.created';
    }

    await auditService.record({
      organizationId,
      actorId: actorUserId,
      action,
      targetType: 'Membership',
      targetId: membership._id,
      metadata: { role: claimed.intendedRole },
      requestId,
      session,
    });

    await auditService.record({
      organizationId,
      actorId: actorUserId,
      action: 'invitation.accepted',
      targetType: 'Invitation',
      targetId: claimed._id,
      metadata: {},
      requestId,
      session,
    });

    return { organizationId: organizationId.toString(), membership: membership.toPublic() };
  });
}

async function rejectInvitation(rawToken, actorUserId, requestId = null) {
  const invitation = await loadAcceptableInvitation(rawToken, actorUserId);
  const organizationId = invitation.organizationId;

  return withTransaction(async (session) => {
    const rejected = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        organizationId,
        status: 'PENDING',
        expiresAt: { $gt: new Date() },
      },
      { $set: { status: 'REJECTED', rejectedAt: new Date() } },
      { returnDocument: 'after', session },
    );
    if (!rejected) {
      throw new AppError(409, 'CONFLICT', 'Invitation is no longer pending');
    }

    await auditService.record({
      organizationId,
      actorId: actorUserId,
      action: 'invitation.rejected',
      targetType: 'Invitation',
      targetId: rejected._id,
      metadata: {},
      requestId,
      session,
    });

    return rejected.toPublic();
  });
}

module.exports = {
  createInvitation,
  listInvitations,
  revokeInvitation,
  acceptInvitation,
  rejectInvitation,
};

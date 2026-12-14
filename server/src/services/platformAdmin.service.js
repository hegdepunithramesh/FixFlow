const PlatformAdmin = require('../models/platformAdmin.model');
const PlatformAuditLog = require('../models/platformAuditLog.model');
const TechnicianProfile = require('../models/technicianProfile.model');
const Organization = require('../models/organization.model');
const User = require('../models/user.model');
const { AppError } = require('../utils/AppError');
const { withTransaction } = require('../utils/withTransaction');
const platformAuditService = require('./platformAudit.service');

async function getActivePlatformAdmin(userId) {
  return PlatformAdmin.findOne({ userId, status: 'ACTIVE' });
}

async function grantPlatformAdmin({
  targetUserId,
  actorId = null,
  reason = '',
  requestId = null,
  source = 'api',
}) {
  return withTransaction(async (session) => {
    const user = await User.findById(targetUserId).select('status').session(session);
    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }
    if (user.status !== 'active') {
      throw new AppError(409, 'CONFLICT', 'User account must be active');
    }

    const existing = await PlatformAdmin.findOne({ userId: targetUserId }).session(session);
    if (existing && existing.status === 'ACTIVE') {
      return { platformAdmin: existing.toPublic(), created: false };
    }

    const now = new Date();
    let admin;
    if (existing) {
      existing.status = 'ACTIVE';
      existing.grantedBy = actorId;
      existing.grantedAt = now;
      existing.revokedAt = null;
      existing.revokedBy = null;
      existing.reason = reason;
      admin = await existing.save({ session });
    } else {
      [admin] = await PlatformAdmin.create(
        [
          {
            userId: targetUserId,
            status: 'ACTIVE',
            grantedBy: actorId,
            grantedAt: now,
            reason,
          },
        ],
        { session },
      );
    }

    await platformAuditService.record({
      actorId,
      action: 'platform_admin.granted',
      targetType: 'PlatformAdmin',
      targetId: admin._id,
      metadata: { targetUserId: String(targetUserId), reason, source },
      requestId,
      session,
    });

    return { platformAdmin: admin.toPublic(), created: true };
  });
}

async function revokePlatformAdmin({ targetUserId, actorId, reason = '', requestId = null }) {
  return withTransaction(async (session) => {
    const admin = await PlatformAdmin.findOne({
      userId: targetUserId,
      status: 'ACTIVE',
    }).session(session);
    if (!admin) {
      throw new AppError(404, 'NOT_FOUND', 'Active platform admin record not found');
    }

    admin.status = 'REVOKED';
    admin.revokedAt = new Date();
    admin.revokedBy = actorId;
    if (reason) admin.reason = reason;
    await admin.save({ session });

    await platformAuditService.record({
      actorId,
      action: 'platform_admin.revoked',
      targetType: 'PlatformAdmin',
      targetId: admin._id,
      metadata: { targetUserId: String(targetUserId), reason },
      requestId,
      session,
    });

    return admin.toPublic();
  });
}

async function listTechnicians({
  verificationStatus,
  specialization,
  availability,
  page = 1,
  limit = 20,
} = {}) {
  const filter = {};
  if (verificationStatus) filter.verificationStatus = verificationStatus;
  if (specialization) filter.specializations = specialization;
  if (availability) filter.availability = availability;

  const total = await TechnicianProfile.countDocuments(filter);
  const profiles = await TechnicianProfile.find(filter)
    .populate('userId', 'name email phone status')
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  return {
    items: profiles.map((profile) => ({
      ...profile.toPublic(),
      userId: profile.userId?._id ? profile.userId._id.toString() : profile.userId.toString(),
      user: profile.userId?._id
        ? {
            id: profile.userId._id.toString(),
            name: profile.userId.name,
            email: profile.userId.email,
            phone: profile.userId.phone ?? null,
            status: profile.userId.status,
          }
        : null,
    })),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function getTechnician(technicianId) {
  const profile = await TechnicianProfile.findById(technicianId).populate(
    'userId',
    'name email phone status',
  );
  if (!profile) {
    throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
  }
  return {
    ...profile.toPublic(),
    userId: profile.userId?._id ? profile.userId._id.toString() : profile.userId.toString(),
    user: profile.userId?._id
      ? {
          id: profile.userId._id.toString(),
          name: profile.userId.name,
          email: profile.userId.email,
          phone: profile.userId.phone ?? null,
          status: profile.userId.status,
        }
      : null,
  };
}

async function verifyTechnician(technicianId, actorId, requestId = null) {
  const now = new Date();

  return withTransaction(async (session) => {
    const existing = await TechnicianProfile.findById(technicianId).session(session);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
    }

    const updated = await TechnicianProfile.findOneAndUpdate(
      { _id: technicianId, verificationStatus: 'PENDING_VERIFICATION' },
      {
        $set: {
          verificationStatus: 'VERIFIED',
          verifiedBy: actorId,
          verifiedAt: now,
        },
      },
      { returnDocument: 'after', session },
    );

    if (!updated) {
      throw new AppError(409, 'CONFLICT', 'Only PENDING_VERIFICATION technicians can be verified');
    }

    const action = existing.suspendedAt ? 'technician.reverified' : 'technician.verified';
    await platformAuditService.record({
      actorId,
      action,
      targetType: 'TechnicianProfile',
      targetId: updated._id,
      metadata: { technicianUserId: updated.userId.toString() },
      requestId,
      session,
    });

    return updated.toPublic();
  });
}

async function suspendTechnician(technicianId, actorId, { reason }, requestId = null) {
  const now = new Date();

  return withTransaction(async (session) => {
    const existing = await TechnicianProfile.findById(technicianId).session(session);
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Technician profile not found');
    }

    const updated = await TechnicianProfile.findOneAndUpdate(
      {
        _id: technicianId,
        verificationStatus: { $in: ['VERIFIED', 'PENDING_VERIFICATION'] },
      },
      {
        $set: {
          verificationStatus: 'SUSPENDED',
          suspendedBy: actorId,
          suspendedAt: now,
          suspensionReason: reason,
        },
      },
      { returnDocument: 'after', session },
    );

    if (!updated) {
      throw new AppError(409, 'CONFLICT', 'Technician profile is already suspended');
    }

    await platformAuditService.record({
      actorId,
      action: 'technician.suspended',
      targetType: 'TechnicianProfile',
      targetId: updated._id,
      metadata: { technicianUserId: updated.userId.toString(), reason },
      requestId,
      session,
    });

    return updated.toPublic();
  });
}

async function getPlatformStats() {
  const [
    totalUsers,
    activeOrganizations,
    activePlatformAdmins,
    pendingTechnicians,
    verifiedTechnicians,
    suspendedTechnicians,
  ] = await Promise.all([
    User.countDocuments({}),
    Organization.countDocuments({ status: 'ACTIVE' }),
    PlatformAdmin.countDocuments({ status: 'ACTIVE' }),
    TechnicianProfile.countDocuments({ verificationStatus: 'PENDING_VERIFICATION' }),
    TechnicianProfile.countDocuments({ verificationStatus: 'VERIFIED' }),
    TechnicianProfile.countDocuments({ verificationStatus: 'SUSPENDED' }),
  ]);

  return {
    users: { total: totalUsers },
    organizations: { active: activeOrganizations },
    platformAdmins: { active: activePlatformAdmins },
    technicians: {
      pendingVerification: pendingTechnicians,
      verified: verifiedTechnicians,
      suspended: suspendedTechnicians,
    },
  };
}

async function listPlatformAuditLogs({ page = 1, limit = 20 } = {}) {
  const total = await PlatformAuditLog.countDocuments({});
  const items = await PlatformAuditLog.find({})
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return {
    items: items.map((entry) => ({
      id: entry._id.toString(),
      actorId: entry.actorId ? entry.actorId.toString() : null,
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
  getActivePlatformAdmin,
  grantPlatformAdmin,
  revokePlatformAdmin,
  listTechnicians,
  getTechnician,
  verifyTechnician,
  suspendTechnician,
  getPlatformStats,
  listPlatformAuditLogs,
};

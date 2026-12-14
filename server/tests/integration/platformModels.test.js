const mongoose = require('mongoose');
const { startTestDb } = require('../helpers/testDb');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const User = require('../../src/models/user.model');
const PlatformAdmin = require('../../src/models/platformAdmin.model');
const PlatformAuditLog = require('../../src/models/platformAuditLog.model');
const TechnicianProfile = require('../../src/models/technicianProfile.model');
const AdminJoinRequest = require('../../src/models/adminJoinRequest.model');
const Membership = require('../../src/models/membership.model');
const { auditLegacyData } = require('../../scripts/auditLegacyTechnicianData');

function objectId() {
  return new mongoose.Types.ObjectId();
}

describe('Platform, Technician, AdminJoinRequest models and User phone', () => {
  let db;

  beforeAll(async () => {
    db = await startTestDb();
    await ensureCriticalIndexes();
  });

  afterAll(async () => {
    await db?.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      PlatformAdmin.deleteMany({}),
      PlatformAuditLog.collection.deleteMany({}),
      TechnicianProfile.deleteMany({}),
      AdminJoinRequest.deleteMany({}),
      Membership.collection.deleteMany({}),
    ]);
  });

  it('supports optional E.164 phone on User with partial uniqueness', async () => {
    const u1 = await User.create({ name: 'A', email: 'a@example.com', passwordHash: 'hash' });
    const u2 = await User.create({ name: 'B', email: 'b@example.com', passwordHash: 'hash' });
    expect(u1.toPublic().phone).toBeNull();
    expect(u2.toPublic().phone).toBeNull();

    const u3 = await User.create({
      name: 'C',
      email: 'c@example.com',
      phone: '+14155552671',
      passwordHash: 'hash',
    });
    expect(u3.toPublic().phone).toBe('+14155552671');

    await expect(
      User.create({
        name: 'D',
        email: 'd@example.com',
        phone: '+14155552671',
        passwordHash: 'hash',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      User.create({
        name: 'E',
        email: 'e@example.com',
        phone: 'invalid-phone',
        passwordHash: 'hash',
      }),
    ).rejects.toThrow();
  });

  it('enforces unique userId on PlatformAdmin and append-only PlatformAuditLog', async () => {
    const userId = objectId();
    await PlatformAdmin.create({ userId, status: 'ACTIVE' });
    await expect(PlatformAdmin.create({ userId, status: 'REVOKED' })).rejects.toMatchObject({
      code: 11000,
    });

    const log = await PlatformAuditLog.create({
      actorId: userId,
      action: 'platform_admin.granted',
      targetType: 'PlatformAdmin',
      targetId: objectId(),
      metadata: { source: 'test' },
    });
    await expect(
      PlatformAuditLog.updateOne({ _id: log._id }, { $set: { action: 'platform_admin.revoked' } }),
    ).rejects.toThrow(/append-only/i);
  });

  it('enforces unique userId on TechnicianProfile and partial unique PENDING on AdminJoinRequest', async () => {
    const userId = objectId();
    const organizationId = objectId();

    const profile = await TechnicianProfile.create({
      userId,
      specializations: ['Electrical', 'Plumbing'],
      skills: ['Wiring'],
      experienceYears: 3,
      serviceAreas: ['Bengaluru'],
    });
    expect(profile.verificationStatus).toBe('PENDING_VERIFICATION');

    await expect(
      TechnicianProfile.create({ userId, specializations: ['Hardware'] }),
    ).rejects.toMatchObject({ code: 11000 });

    const req1 = await AdminJoinRequest.create({ organizationId, userId, reason: 'Ops lead' });
    expect(req1.status).toBe('PENDING');

    await expect(
      AdminJoinRequest.create({ organizationId, userId, reason: 'Duplicate' }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('runs read-only legacy data audit without mutating records', async () => {
    const userId = objectId();
    const orgId = objectId();
    await Membership.collection.insertOne({
      organizationId: orgId,
      userId,
      role: 'TECHNICIAN',
      status: 'ACTIVE',
      joinedAt: new Date(),
    });

    const report = await auditLegacyData();
    expect(report.readOnly).toBe(true);
    expect(report.legacyTechnicianMemberships.active).toBe(1);
    expect(await Membership.collection.countDocuments({ role: 'TECHNICIAN' })).toBe(1);
  });
});

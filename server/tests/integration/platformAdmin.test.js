const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { resetOrgDb, createUser, bearer } = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const TechnicianProfile = require('../../src/models/technicianProfile.model');
const PlatformAdmin = require('../../src/models/platformAdmin.model');
const PlatformAuditLog = require('../../src/models/platformAuditLog.model');
const { bootstrapSuperAdminByEmail } = require('../../scripts/bootstrapSuperAdmin');
const { revokePlatformAdmin } = require('../../src/services/platformAdmin.service');

describe('Platform Super Admin technician verification and governance', () => {
  let db;
  let env;
  let app;

  beforeAll(async () => {
    db = await startTestDb();
    await ensureCriticalIndexes();
    env = makeTestEnv();
  });

  afterAll(async () => {
    await db?.stop();
  });

  beforeEach(async () => {
    app = createTestApp({ env });
    await Promise.all([
      resetOrgDb(),
      TechnicianProfile.deleteMany({}),
      PlatformAdmin.deleteMany({}),
      PlatformAuditLog.collection.deleteMany({}),
    ]);
  });

  it('rejects non-admins and revoked PlatformAdmins on all platform endpoints', async () => {
    const regular = await createUser({ email: 'regular@example.com' });
    const admin = await createUser({ email: 'revoked-admin@example.com' });
    await bootstrapSuperAdminByEmail({ email: 'revoked-admin@example.com' });
    await revokePlatformAdmin({ targetUserId: admin._id, actorId: admin._id, reason: 'Expired' });

    for (const actor of [regular, admin]) {
      const list = await request(app).get('/api/platform/technicians').set(bearer(actor, env));
      expect(list.status).toBe(403);

      const stats = await request(app).get('/api/platform/stats').set(bearer(actor, env));
      expect(stats.status).toBe(403);

      const logs = await request(app).get('/api/platform/audit-logs').set(bearer(actor, env));
      expect(logs.status).toBe(403);
    }
  });

  it('enforces verification lifecycle, blocks direct SUSPENDED -> VERIFIED, and handles concurrent verify', async () => {
    const admin = await createUser({ email: 'platform-owner@example.com' });
    await bootstrapSuperAdminByEmail({ email: 'platform-owner@example.com' });
    const tech = await createUser({ email: 'field-tech@example.com' });

    const profile = await TechnicianProfile.create({
      userId: tech._id,
      specializations: ['HVAC', 'AC/Refrigeration'].filter((s) => s !== 'HVAC'),
      skills: ['Chillier'],
      experienceYears: 7,
      description: 'Industrial HVAC and refrigeration technician.',
      currentLocation: { city: 'Pune', state: 'MH', pinCode: '411001' },
      serviceAreas: ['Pune'],
      verificationStatus: 'PENDING_VERIFICATION',
    });

    const listRes = await request(app)
      .get('/api/platform/technicians?verificationStatus=PENDING_VERIFICATION')
      .set(bearer(admin, env));
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.total).toBe(1);

    const [v1, v2] = await Promise.all([
      request(app).post(`/api/platform/technicians/${profile._id}/verify`).set(bearer(admin, env)),
      request(app).post(`/api/platform/technicians/${profile._id}/verify`).set(bearer(admin, env)),
    ]);
    expect([v1.status, v2.status].sort()).toEqual([200, 409]);

    const suspended = await request(app)
      .post(`/api/platform/technicians/${profile._id}/suspend`)
      .set(bearer(admin, env))
      .send({ reason: 'Safety policy violation' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.technician.verificationStatus).toBe('SUSPENDED');

    const directReverify = await request(app)
      .post(`/api/platform/technicians/${profile._id}/verify`)
      .set(bearer(admin, env));
    expect(directReverify.status).toBe(409);

    await request(app).post('/api/technicians/profile/me/reverification').set(bearer(tech, env));

    const reverified = await request(app)
      .post(`/api/platform/technicians/${profile._id}/verify`)
      .set(bearer(admin, env));
    expect(reverified.status).toBe(200);
    expect(reverified.body.data.technician.verificationStatus).toBe('VERIFIED');

    const stats = await request(app).get('/api/platform/stats').set(bearer(admin, env));
    expect(stats.status).toBe(200);
    expect(stats.body.data.stats.technicians.verified).toBe(1);

    const auditLogs = await request(app).get('/api/platform/audit-logs').set(bearer(admin, env));
    expect(auditLogs.status).toBe(200);
    const actions = auditLogs.body.data.items.map((item) => item.action);
    expect(actions).toContain('technician.verified');
    expect(actions).toContain('technician.suspended');
    expect(actions).toContain('technician.reverified');
  });
});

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

describe('Global technician profile and directory', () => {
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

  function validProfilePayload(overrides = {}) {
    return {
      specializations: ['Electrical', 'Networking'],
      skills: ['Fiber', 'Breaker Panels'],
      experienceYears: 4,
      description: 'Certified commercial electrical and network technician.',
      currentLocation: { city: 'Bengaluru', state: 'KA', pinCode: '560001' },
      serviceAreas: ['Indiranagar', 'Koramangala'],
      ...overrides,
    };
  }

  it('creates, reads, and updates own technician profile while rejecting verificationStatus tampering', async () => {
    const tech = await createUser({ email: 'tech@example.com' });

    const created = await request(app)
      .post('/api/technicians/profile')
      .set(bearer(tech, env))
      .send(validProfilePayload());
    expect(created.status).toBe(201);
    expect(created.body.data.profile.verificationStatus).toBe('PENDING_VERIFICATION');
    expect(created.body.data.profile.availability).toBe('AVAILABLE');

    const duplicate = await request(app)
      .post('/api/technicians/profile')
      .set(bearer(tech, env))
      .send(validProfilePayload());
    expect(duplicate.status).toBe(409);

    const mine = await request(app).get('/api/technicians/profile/me').set(bearer(tech, env));
    expect(mine.status).toBe(200);
    expect(mine.body.data.profile.id).toBe(created.body.data.profile.id);

    const tampered = await request(app)
      .patch('/api/technicians/profile/me')
      .set(bearer(tech, env))
      .send({ verificationStatus: 'VERIFIED' });
    expect(tampered.status).toBe(400);

    const updated = await request(app)
      .patch('/api/technicians/profile/me')
      .set(bearer(tech, env))
      .send({ availability: 'UNAVAILABLE', experienceYears: 6 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.profile.availability).toBe('UNAVAILABLE');
    expect(updated.body.data.profile.experienceYears).toBe(6);
  });

  it('lists only VERIFIED and AVAILABLE technicians in directory without private fields', async () => {
    const adminUser = await createUser({ email: 'admin@example.com' });
    await bootstrapSuperAdminByEmail({ email: 'admin@example.com' });

    const viewer = await createUser({ email: 'viewer@example.com' });
    const verifiedAvailable = await createUser({
      name: 'Verified Tech',
      email: 'v-avail@example.com',
      phone: '+14155550201',
    });
    const verifiedUnavailable = await createUser({
      name: 'Busy Tech',
      email: 'v-busy@example.com',
    });
    const pendingTech = await createUser({ name: 'Pending Tech', email: 'pending@example.com' });

    const p1 = await request(app)
      .post('/api/technicians/profile')
      .set(bearer(verifiedAvailable, env))
      .send(validProfilePayload({ specializations: ['Plumbing'], serviceAreas: ['Whitefield'] }));
    const p2 = await request(app)
      .post('/api/technicians/profile')
      .set(bearer(verifiedUnavailable, env))
      .send(
        validProfilePayload({
          specializations: ['Plumbing'],
          availability: 'UNAVAILABLE',
        }),
      );
    await request(app)
      .post('/api/technicians/profile')
      .set(bearer(pendingTech, env))
      .send(validProfilePayload({ specializations: ['Plumbing'] }));

    await request(app)
      .post(`/api/platform/technicians/${p1.body.data.profile.id}/verify`)
      .set(bearer(adminUser, env));
    await request(app)
      .post(`/api/platform/technicians/${p2.body.data.profile.id}/verify`)
      .set(bearer(adminUser, env));

    const directory = await request(app)
      .get('/api/technicians?specialization=Plumbing&serviceArea=Whitefield')
      .set(bearer(viewer, env));

    expect(directory.status).toBe(200);
    expect(directory.body.data.total).toBe(1);
    const entry = directory.body.data.items[0];
    expect(entry.user.name).toBe('Verified Tech');
    expect(entry.user).not.toHaveProperty('email');
    expect(entry.user).not.toHaveProperty('phone');
    expect(entry).not.toHaveProperty('verifiedBy');
    expect(entry).not.toHaveProperty('suspensionReason');
  });

  it('allows SUSPENDED technician to request re-verification only when suspended', async () => {
    const adminUser = await createUser({ email: 'super@example.com' });
    await bootstrapSuperAdminByEmail({ email: 'super@example.com' });
    const tech = await createUser({ email: 'reverify@example.com' });

    const created = await request(app)
      .post('/api/technicians/profile')
      .set(bearer(tech, env))
      .send(validProfilePayload());
    const profileId = created.body.data.profile.id;

    const notSuspended = await request(app)
      .post('/api/technicians/profile/me/reverification')
      .set(bearer(tech, env));
    expect(notSuspended.status).toBe(409);

    await request(app)
      .post(`/api/platform/technicians/${profileId}/verify`)
      .set(bearer(adminUser, env));
    await request(app)
      .post(`/api/platform/technicians/${profileId}/suspend`)
      .set(bearer(adminUser, env))
      .send({ reason: 'Expired license' });

    const requested = await request(app)
      .post('/api/technicians/profile/me/reverification')
      .set(bearer(tech, env));
    expect(requested.status).toBe(200);
    expect(requested.body.data.profile.verificationStatus).toBe('PENDING_VERIFICATION');
  });
});

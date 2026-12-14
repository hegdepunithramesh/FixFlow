const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const {
  TRUSTED_ORIGIN,
  resetOrgDb,
  createUser,
  bearer,
  createOrganizationWithOwner,
  addMember,
} = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const AuditLog = require('../../src/models/auditLog.model');

describe('Organization discovery, joining policies, and join codes', () => {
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
    await resetOrgDb();
  });

  it('discovers only ACTIVE PUBLIC organizations and never leaks PRIVATE or joinCodeHash', async () => {
    const owner = await createUser();
    const seeker = await createUser();

    await createOrganizationWithOwner(owner, {
      name: 'Public Campus',
      type: 'college',
      city: 'Bengaluru',
      state: 'KA',
      visibility: 'PUBLIC',
      joining: { directJoiningEnabled: true, requireJoinCode: false },
    });
    await createOrganizationWithOwner(owner, {
      name: 'Private Lab',
      type: 'company',
      city: 'Bengaluru',
      state: 'KA',
      visibility: 'PRIVATE',
    });
    await createOrganizationWithOwner(owner, {
      name: 'Archived Public',
      visibility: 'PUBLIC',
      status: 'ARCHIVED',
    });

    const response = await request(app)
      .get('/api/organizations/discover?city=Bengaluru&type=college')
      .set(bearer(seeker, env));

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(1);
    expect(response.body.data.items[0].name).toBe('Public Campus');
    expect(response.body.data.items[0].joining).not.toHaveProperty('joinCodeHash');
  });

  it('allows unauthenticated discovery for public registration', async () => {
    const owner = await createUser();
    await createOrganizationWithOwner(owner, {
      name: 'Public Campus',
      visibility: 'PUBLIC',
    });
    await createOrganizationWithOwner(owner, {
      name: 'Hidden Campus',
      visibility: 'PRIVATE',
    });

    const response = await request(app).get('/api/organizations/discover');

    expect(response.status).toBe(200);
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].name).toBe('Public Campus');
    expect(response.body.data.items[0].joining).not.toHaveProperty('joinCodeHash');
  });

  it('enforces the joining policy matrix on create and update', async () => {
    const owner = await createUser();
    const admin = await createUser();

    const invalidCombo = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({
        name: 'Bad Policy',
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: false, requireJoinCode: true },
      });
    expect(invalidCombo.status).toBe(400);

    const privateOpen = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({
        name: 'Private Open',
        visibility: 'PRIVATE',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      });
    expect(privateOpen.status).toBe(400);

    const org = await createOrganizationWithOwner(owner, { visibility: 'PRIVATE' });
    await addMember(org, admin, 'ADMIN');

    const byAdmin = await request(app)
      .patch(`/api/organizations/${org._id}/joining`)
      .set(bearer(admin, env))
      .send({ visibility: 'PUBLIC', directJoiningEnabled: true, requireJoinCode: false });
    expect(byAdmin.status).toBe(403);
  });

  it('allows REPORTER direct join for PUBLIC open orgs and blocks disabled joining', async () => {
    const owner = await createUser();
    const reporter = await createUser();

    const openOrg = await createOrganizationWithOwner(owner, {
      visibility: 'PUBLIC',
      joining: { directJoiningEnabled: true, requireJoinCode: false },
    });
    const closedOrg = await createOrganizationWithOwner(owner, {
      visibility: 'PUBLIC',
      joining: { directJoiningEnabled: false, requireJoinCode: false },
    });

    const ok = await request(app)
      .post(`/api/organizations/${openOrg._id}/join`)
      .set(bearer(reporter, env))
      .send({});
    expect(ok.status).toBe(200);
    expect(ok.body.data.membership.role).toBe('REPORTER');

    const blocked = await request(app)
      .post(`/api/organizations/${closedOrg._id}/join`)
      .set(bearer(reporter, env))
      .send({});
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('JOIN_NOT_ALLOWED');
  });

  it('supports join codes on PRIVATE orgs, rotation invalidation, and OWNER-only audit logs', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const joiner = await createUser();

    const created = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({
        name: 'Protected Org',
        visibility: 'PRIVATE',
        joining: { directJoiningEnabled: true, requireJoinCode: true },
      });
    expect(created.status).toBe(201);
    const orgId = created.body.data.organization.id;
    const initialCode = created.body.data.joinCode;
    expect(initialCode).toBeTruthy();
    expect(created.body.data.organization.joining).not.toHaveProperty('joinCodeHash');

    await addMember({ _id: orgId }, admin, 'ADMIN');

    const wrongCode = await request(app)
      .post(`/api/organizations/${orgId}/join`)
      .set(bearer(joiner, env))
      .send({ joinCode: 'WRONG999' });
    expect(wrongCode.status).toBe(403);
    expect(wrongCode.body.error.code).toBe('JOIN_CODE_INVALID');

    const adminRotate = await request(app)
      .post(`/api/organizations/${orgId}/join-code/rotate`)
      .set(bearer(admin, env));
    expect(adminRotate.status).toBe(403);

    const rotated = await request(app)
      .post(`/api/organizations/${orgId}/join-code/rotate`)
      .set(bearer(owner, env));
    expect(rotated.status).toBe(200);
    const newCode = rotated.body.data.joinCode;
    expect(newCode).not.toBe(initialCode);

    const oldCodeRejected = await request(app)
      .post(`/api/organizations/${orgId}/join`)
      .set(bearer(joiner, env))
      .send({ joinCode: initialCode });
    expect(oldCodeRejected.status).toBe(403);

    const joined = await request(app)
      .post(`/api/organizations/${orgId}/join`)
      .set(bearer(joiner, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ joinCode: newCode });
    expect(joined.status).toBe(200);
    expect(
      await Membership.countDocuments({
        organizationId: orgId,
        userId: joiner._id,
        role: 'REPORTER',
      }),
    ).toBe(1);

    const adminLogs = await request(app)
      .get(`/api/organizations/${orgId}/audit-logs`)
      .set(bearer(admin, env));
    expect(adminLogs.status).toBe(403);

    const ownerLogs = await request(app)
      .get(`/api/organizations/${orgId}/audit-logs`)
      .set(bearer(owner, env));
    expect(ownerLogs.status).toBe(200);
    expect(ownerLogs.body.data.items.length).toBeGreaterThanOrEqual(3);

    const reporterLogs = await request(app)
      .get(`/api/organizations/${orgId}/audit-logs`)
      .set(bearer(joiner, env));
    expect(reporterLogs.status).toBe(403);

    const orgGet = await request(app).get(`/api/organizations/${orgId}`).set(bearer(owner, env));
    expect(orgGet.status).toBe(200);
    expect(orgGet.body.data.organization.joining).not.toHaveProperty('joinCodeHash');
    expect(rotated.body.data.organization.joining).not.toHaveProperty('joinCodeHash');

    const ordinaryDoc = await Organization.findById(orgId).lean();
    expect(ordinaryDoc.joining).not.toHaveProperty('joinCodeHash');

    const auditDocs = await AuditLog.find({ organizationId: orgId }).lean();
    expect(JSON.stringify(auditDocs)).not.toContain(newCode);
    expect(JSON.stringify(auditDocs)).not.toContain('joinCodeHash');
  });

  it('requires valid code for PUBLIC + code-required, blocks ARCHIVED/PRIVATE-disabled joins, and rate-limits join attempts', async () => {
    const owner = await createUser();
    const seeker = await createUser();

    const publicCoded = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({
        name: 'Public Coded',
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: true },
      });
    expect(publicCoded.status).toBe(201);
    const publicOrgId = publicCoded.body.data.organization.id;

    const missingCode = await request(app)
      .post(`/api/organizations/${publicOrgId}/join`)
      .set(bearer(seeker, env))
      .send({});
    expect(missingCode.status).toBe(403);
    expect(missingCode.body.error.code).toBe('JOIN_CODE_INVALID');

    const validJoin = await request(app)
      .post(`/api/organizations/${publicOrgId}/join`)
      .set(bearer(seeker, env))
      .send({ joinCode: publicCoded.body.data.joinCode });
    expect(validJoin.status).toBe(200);

    const privateClosed = await createOrganizationWithOwner(owner, {
      visibility: 'PRIVATE',
      joining: { directJoiningEnabled: false, requireJoinCode: false },
    });
    const privateJoin = await request(app)
      .post(`/api/organizations/${privateClosed._id}/join`)
      .set(bearer(seeker, env))
      .send({});
    expect(privateJoin.status).toBe(403);
    expect(privateJoin.body.error.code).toBe('JOIN_NOT_ALLOWED');

    const archivedOrg = await createOrganizationWithOwner(owner, {
      visibility: 'PUBLIC',
      status: 'ARCHIVED',
      joining: { directJoiningEnabled: true, requireJoinCode: false },
    });
    const archivedJoin = await request(app)
      .post(`/api/organizations/${archivedOrg._id}/join`)
      .set(bearer(seeker, env))
      .send({});
    expect(archivedJoin.status).toBe(409);
    expect(archivedJoin.body.error.code).toBe('ORGANIZATION_ARCHIVED');

    const limitedEnv = makeTestEnv({ LOGIN_RATE_LIMIT_MAX: 2 });
    const limitedApp = createTestApp({ env: limitedEnv });

    const r1 = await request(limitedApp)
      .post(`/api/organizations/${publicOrgId}/join`)
      .set(bearer(seeker, limitedEnv))
      .send({ joinCode: 'BAD11111' });
    const r2 = await request(limitedApp)
      .post(`/api/organizations/${publicOrgId}/join`)
      .set(bearer(seeker, limitedEnv))
      .send({ joinCode: 'BAD22222' });
    const r3 = await request(limitedApp)
      .post(`/api/organizations/${publicOrgId}/join`)
      .set(bearer(seeker, limitedEnv))
      .send({ joinCode: 'BAD33333' });

    expect(r1.status).toBe(403);
    expect(r2.status).toBe(403);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
  });
});

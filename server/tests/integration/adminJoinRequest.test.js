const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const {
  resetOrgDb,
  createUser,
  bearer,
  createOrganizationWithOwner,
  addMember,
} = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const AdminJoinRequest = require('../../src/models/adminJoinRequest.model');
const Membership = require('../../src/models/membership.model');
const AuditLog = require('../../src/models/auditLog.model');

describe('AdminJoinRequest lifecycle and concurrency', () => {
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
    await Promise.all([resetOrgDb(), AdminJoinRequest.deleteMany({})]);
  });

  it('creates, prevents duplicates, enforces OWNER-only review, and handles concurrent approvals', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const applicant = await createUser();
    const org = await createOrganizationWithOwner(owner);
    await addMember(org, admin, 'ADMIN');

    const created = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests`)
      .set(bearer(applicant, env))
      .send({ reason: 'Facilities coordinator' });
    expect(created.status).toBe(201);
    const requestId = created.body.data.request.id;

    const duplicate = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests`)
      .set(bearer(applicant, env))
      .send({ reason: 'Duplicate' });
    expect(duplicate.status).toBe(409);

    const listByAdmin = await request(app)
      .get(`/api/organizations/${org._id}/admin-requests`)
      .set(bearer(admin, env));
    expect(listByAdmin.status).toBe(403);

    const approveByAdmin = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests/${requestId}/approve`)
      .set(bearer(admin, env))
      .send({});
    expect(approveByAdmin.status).toBe(403);

    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/organizations/${org._id}/admin-requests/${requestId}/approve`)
        .set(bearer(owner, env))
        .send({ reviewNote: 'Welcome' }),
      request(app)
        .post(`/api/organizations/${org._id}/admin-requests/${requestId}/approve`)
        .set(bearer(owner, env))
        .send({ reviewNote: 'Race' }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(
      await Membership.countDocuments({
        organizationId: org._id,
        userId: applicant._id,
        role: 'ADMIN',
        status: 'ACTIVE',
      }),
    ).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'admin_request.approved' })).toBe(1);
  });

  it('allows requester-only cancellation and OWNER rejection', async () => {
    const owner = await createUser();
    const applicant1 = await createUser();
    const applicant2 = await createUser();
    const org = await createOrganizationWithOwner(owner);

    const req1 = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests`)
      .set(bearer(applicant1, env))
      .send({ reason: 'Need admin' });
    const req1Id = req1.body.data.request.id;

    const cancelByOther = await request(app)
      .post(`/api/admin-requests/${req1Id}/cancel`)
      .set(bearer(applicant2, env));
    expect(cancelByOther.status).toBe(403);

    const cancelByOwner = await request(app)
      .post(`/api/admin-requests/${req1Id}/cancel`)
      .set(bearer(applicant1, env));
    expect(cancelByOwner.status).toBe(200);
    expect(cancelByOwner.body.data.request.status).toBe('CANCELLED');

    const req2 = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests`)
      .set(bearer(applicant2, env))
      .send({ reason: 'Ops' });
    const req2Id = req2.body.data.request.id;

    const rejected = await request(app)
      .post(`/api/organizations/${org._id}/admin-requests/${req2Id}/reject`)
      .set(bearer(owner, env))
      .send({ reviewNote: 'Not needed right now' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.request.status).toBe('REJECTED');
  });
});

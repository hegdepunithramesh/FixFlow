const { Types } = require('mongoose');
const request = require('supertest');

const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { startTestDb } = require('../helpers/testDb');
const {
  resetOrgDb,
  createUser,
  bearer,
  createOrganizationWithOwner,
  addMember,
} = require('../helpers/organizationHelper');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const AuditLog = require('../../src/models/auditLog.model');
const User = require('../../src/models/user.model');

describe('membership management', () => {
  let database;
  let app;
  const env = makeTestEnv();

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([User.init(), Organization.init(), Membership.init(), AuditLog.init()]);
  }, 120000);

  afterAll(async () => {
    if (database) await database.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env });
    await resetOrgDb();
  });

  it('lists only active members', async () => {
    const owner = await createUser();
    const active = await createUser();
    const removed = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, active, 'REPORTER');
    await addMember(organization, removed, 'REPORTER', 'REMOVED');

    const response = await request(app)
      .get(`/api/organizations/${organization._id}/members`)
      .set(bearer(owner, env));

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.items.map((item) => item.userId)).not.toContain(
      removed._id.toString(),
    );
    expect(response.body.data.items[0]).toHaveProperty('user.email');
    expect(response.body.data.items[0].user).not.toHaveProperty('passwordHash');
  });

  it('allows OWNER role changes and ADMIN assigning REPORTER, but rejects ADMIN granting ADMIN or REPORTER acting', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const reporter = await createUser();
    const target = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, admin, 'ADMIN');
    await addMember(organization, reporter, 'REPORTER');
    const targetMembership = await addMember(organization, target, 'REPORTER');

    const byOwner = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${target._id}`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'ADMIN' });
    expect(byOwner.status).toBe(200);
    expect(byOwner.body.data.membership.role).toBe('ADMIN');

    const adminGrantAdmin = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${reporter._id}`)
      .set(bearer(admin, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'ADMIN' });
    expect(adminGrantAdmin.status).toBe(403);

    const adminDemoteAdmin = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${target._id}`)
      .set(bearer(admin, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'REPORTER' });
    expect(adminDemoteAdmin.status).toBe(403);

    const byReporter = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${target._id}`)
      .set(bearer(reporter, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'REPORTER' });
    expect(byReporter.status).toBe(403);

    const refreshed = await Membership.findById(targetMembership._id);
    expect(refreshed.role).toBe('ADMIN');
    expect(await AuditLog.countDocuments({ action: 'membership.role_changed' })).toBe(1);
  });

  it('rejects assigning OWNER through role change', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const target = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, admin, 'ADMIN');
    await addMember(organization, target, 'REPORTER');

    const response = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${target._id}`)
      .set(bearer(admin, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'OWNER' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects demoting or removing the OWNER', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);

    const demote = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${owner._id}`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'ADMIN' });
    expect(demote.status).toBe(403);

    const remove = await request(app)
      .delete(`/api/organizations/${organization._id}/members/${owner._id}`)
      .set(bearer(owner, env));
    expect([403, 409]).toContain(remove.status);
  });

  it('soft-removes a non-owner member and records audit', async () => {
    const owner = await createUser();
    const member = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, member, 'REPORTER');

    const response = await request(app)
      .delete(`/api/organizations/${organization._id}/members/${member._id}`)
      .set(bearer(owner, env));

    expect(response.status).toBe(200);
    expect(response.body.data.membership.status).toBe('REMOVED');
    const stored = await Membership.findOne({
      organizationId: organization._id,
      userId: member._id,
    });
    expect(stored.status).toBe('REMOVED');
    expect(stored.removedAt).toBeTruthy();
    expect(await AuditLog.countDocuments({ action: 'membership.removed' })).toBe(1);
  });

  it('rejects ADMIN removing another ADMIN', async () => {
    const owner = await createUser();
    const admin1 = await createUser();
    const admin2 = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, admin1, 'ADMIN');
    await addMember(organization, admin2, 'ADMIN');

    const response = await request(app)
      .delete(`/api/organizations/${organization._id}/members/${admin2._id}`)
      .set(bearer(admin1, env));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    const stored = await Membership.findOne({
      organizationId: organization._id,
      userId: admin2._id,
    });
    expect(stored.status).toBe('ACTIVE');
  });

  it('transfers ownership atomically and makes the previous owner ADMIN', async () => {
    const owner = await createUser();
    const newOwner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, newOwner, 'ADMIN');

    const response = await request(app)
      .post(`/api/organizations/${organization._id}/ownership-transfer`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ newOwnerUserId: newOwner._id.toString() });

    expect(response.status).toBe(200);
    expect(response.body.data.previousOwner.role).toBe('ADMIN');
    expect(response.body.data.newOwner.role).toBe('OWNER');

    const owners = await Membership.find({
      organizationId: organization._id,
      role: 'OWNER',
      status: 'ACTIVE',
    });
    expect(owners).toHaveLength(1);
    expect(String(owners[0].userId)).toBe(newOwner._id.toString());
    expect(await AuditLog.countDocuments({ action: 'ownership.transferred' })).toBe(1);
  });

  it('allows only one concurrent ownership transfer', async () => {
    const owner = await createUser();
    const first = await createUser();
    const second = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, first, 'ADMIN');
    await addMember(organization, second, 'ADMIN');

    const responses = await Promise.all([
      request(app)
        .post(`/api/organizations/${organization._id}/ownership-transfer`)
        .set(bearer(owner, env))
        .set('Origin', 'http://localhost:5173')
        .send({ newOwnerUserId: first._id.toString() }),
      request(app)
        .post(`/api/organizations/${organization._id}/ownership-transfer`)
        .set(bearer(owner, env))
        .set('Origin', 'http://localhost:5173')
        .send({ newOwnerUserId: second._id.toString() }),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses[0]).toBe(200);
    expect([403, 409]).toContain(statuses[1]);
    expect(
      await Membership.countDocuments({
        organizationId: organization._id,
        role: 'OWNER',
        status: 'ACTIVE',
      }),
    ).toBe(1);
  });

  it('denies cross-organization membership operations', async () => {
    const owner = await createUser();
    const otherOwner = await createUser();
    const target = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const otherOrganization = await createOrganizationWithOwner(otherOwner);
    await addMember(otherOrganization, target, 'REPORTER');

    const response = await request(app)
      .patch(`/api/organizations/${organization._id}/members/${target._id}`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ role: 'ADMIN' });

    expect(response.status).toBe(404);
  });

  it('rejects ownership transfer to a suspended account', async () => {
    const owner = await createUser();
    const suspended = await createUser({ status: 'suspended' });
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, suspended, 'ADMIN');

    const response = await request(app)
      .post(`/api/organizations/${organization._id}/ownership-transfer`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ newOwnerUserId: suspended._id.toString() });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');

    const ownerMembership = await Membership.findOne({
      organizationId: organization._id,
      userId: owner._id,
    });
    expect(ownerMembership.role).toBe('OWNER');
    expect(
      await AuditLog.countDocuments({
        action: 'ownership.transferred',
        organizationId: organization._id,
      }),
    ).toBe(0);
  });

  it('rejects ownership transfer when the target account does not exist', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const missingUserId = new Types.ObjectId();
    await Membership.create({
      organizationId: organization._id,
      userId: missingUserId,
      role: 'ADMIN',
      status: 'ACTIVE',
    });

    const response = await request(app)
      .post(`/api/organizations/${organization._id}/ownership-transfer`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ newOwnerUserId: missingUserId.toString() });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
    expect(
      await AuditLog.countDocuments({
        action: 'ownership.transferred',
        organizationId: organization._id,
      }),
    ).toBe(0);
  });

  it('transfers ownership to an active account', async () => {
    const owner = await createUser();
    const active = await createUser({ status: 'active' });
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, active, 'REPORTER');

    const response = await request(app)
      .post(`/api/organizations/${organization._id}/ownership-transfer`)
      .set(bearer(owner, env))
      .set('Origin', 'http://localhost:5173')
      .send({ newOwnerUserId: active._id.toString() });

    expect(response.status).toBe(200);
    expect(response.body.data.newOwner.role).toBe('OWNER');
    expect(response.body.data.previousOwner.role).toBe('ADMIN');
  });
});

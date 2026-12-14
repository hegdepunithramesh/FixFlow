const express = require('express');
const { randomUUID } = require('node:crypto');
const { Types } = require('mongoose');
const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { makeTestEnv } = require('../helpers/testEnv');
const User = require('../../src/models/user.model');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const { createAuthenticate } = require('../../src/middleware/authenticate');
const { createOrganizationContext } = require('../../src/middleware/organizationContext');
const { createRequireRoles } = require('../../src/middleware/requireRoles');
const { createErrorHandler } = require('../../src/middleware/errorHandler');
const tokenService = require('../../src/services/token.service');

function objectId() {
  return new Types.ObjectId();
}

describe('organization context and role authorization', () => {
  let database;
  let app;
  const env = makeTestEnv();

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([User.init(), Organization.init(), Membership.init()]);
  }, 120000);

  afterAll(async () => {
    if (database) {
      await database.stop();
    }
  }, 30000);

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Organization.deleteMany({}),
      Membership.deleteMany({}),
    ]);

    const authenticate = createAuthenticate(env);
    const context = createOrganizationContext();
    const ownerOnly = createRequireRoles('OWNER');
    const adminOrOwner = createRequireRoles('OWNER', 'ADMIN');

    app = express();
    app.use(express.json());
    app.get('/org/:organizationId', authenticate, context, (req, res) =>
      res.status(200).json({
        role: req.organizationContext.role,
        organizationId: req.organizationContext.organization._id.toString(),
      }),
    );
    app.post('/org/:organizationId/owner-only', authenticate, context, ownerOnly, (_req, res) =>
      res.status(200).json({ ok: true }),
    );
    app.post(
      '/org/:organizationId/admin-or-owner',
      authenticate,
      context,
      adminOrOwner,
      (_req, res) => res.status(200).json({ ok: true }),
    );
    app.use(
      createErrorHandler({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      }),
    );
  });

  async function createUser() {
    return User.create({
      name: 'Test User',
      email: `user-${randomUUID()}@example.com`,
      passwordHash: 'test-hash',
    });
  }

  async function createOrganization(createdBy, status = 'ACTIVE') {
    return Organization.create({
      name: 'Test Org',
      slug: `org-${randomUUID()}`,
      createdBy,
      status,
    });
  }

  async function addMembership(organizationId, userId, role, status = 'ACTIVE') {
    return Membership.create({ organizationId, userId, role, status });
  }

  function bearer(user) {
    return `Bearer ${tokenService.issueAccessToken(user, env)}`;
  }

  it('requires authentication', async () => {
    const response = await request(app).get(`/org/${objectId()}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects an invalid organization ID', async () => {
    const user = await createUser();

    const response = await request(app)
      .get('/org/not-an-object-id')
      .set('Authorization', bearer(user));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns the same safe response for a missing organization', async () => {
    const user = await createUser();

    const response = await request(app)
      .get(`/org/${objectId()}`)
      .set('Authorization', bearer(user));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(response.body.error.message).toBe('Not a member of this organization');
  });

  it('denies access without an active membership', async () => {
    const user = await createUser();
    const organization = await createOrganization(user._id);

    const response = await request(app)
      .get(`/org/${organization._id}`)
      .set('Authorization', bearer(user));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects archived organizations', async () => {
    const user = await createUser();
    const organization = await createOrganization(user._id, 'ARCHIVED');
    await addMembership(organization._id, user._id, 'OWNER');

    const response = await request(app)
      .get(`/org/${organization._id}`)
      .set('Authorization', bearer(user));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ORGANIZATION_ARCHIVED');
  });

  it('denies cross-organization access', async () => {
    const user = await createUser();
    const owned = await createOrganization(user._id);
    const other = await createOrganization(user._id);
    await addMembership(owned._id, user._id, 'OWNER');

    const response = await request(app).get(`/org/${other._id}`).set('Authorization', bearer(user));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('attaches the database role for an active member', async () => {
    const user = await createUser();
    const organization = await createOrganization(user._id);
    await addMembership(organization._id, user._id, 'REPORTER');

    const response = await request(app)
      .get(`/org/${organization._id}`)
      .set('Authorization', bearer(user));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      role: 'REPORTER',
      organizationId: organization._id.toString(),
    });
  });

  it('enforces uppercase role boundaries and ignores client role values', async () => {
    const cases = [
      ['OWNER', 200],
      ['ADMIN', 403],
      ['REPORTER', 403],
    ];

    for (const [role, expectedStatus] of cases) {
      const user = await createUser();
      const organization = await createOrganization(user._id);
      await addMembership(organization._id, user._id, role);

      const response = await request(app)
        .post(`/org/${organization._id}/owner-only`)
        .set('Authorization', bearer(user))
        .send({ role: 'OWNER' });

      expect(response.status).toBe(expectedStatus);
    }
  });

  it('allows OWNER and ADMIN for admin-or-owner routes but not REPORTER', async () => {
    for (const [role, expectedStatus] of [
      ['OWNER', 200],
      ['ADMIN', 200],
      ['REPORTER', 403],
    ]) {
      const user = await createUser();
      const organization = await createOrganization(user._id);
      await addMembership(organization._id, user._id, role);

      const response = await request(app)
        .post(`/org/${organization._id}/admin-or-owner`)
        .set('Authorization', bearer(user));

      expect(response.status).toBe(expectedStatus);
    }
  });

  it('rejects invalid role configuration at middleware creation', () => {
    expect(() => createRequireRoles('owner')).toThrow(/Invalid allowed roles/);
    expect(() => createRequireRoles(['OWNER'], 'ADMIN')).toThrow(/not both/);
  });
});

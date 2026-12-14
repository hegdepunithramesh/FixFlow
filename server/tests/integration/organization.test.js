const request = require('supertest');

const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { startTestDb } = require('../helpers/testDb');
const {
  TRUSTED_ORIGIN,
  resetOrgDb,
  createUser,
  bearer,
  addMember,
} = require('../helpers/organizationHelper');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const AuditLog = require('../../src/models/auditLog.model');
const auditService = require('../../src/services/audit.service');

describe('organization CRUD', () => {
  let database;
  let app;
  const env = makeTestEnv();

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([Organization.init(), Membership.init(), AuditLog.init()]);
  }, 120000);

  afterAll(async () => {
    if (database) await database.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env });
    await resetOrgDb();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates an organization with an OWNER membership and audit record', async () => {
    const owner = await createUser();

    const response = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({ name: 'Acme Services', description: 'Main org' });

    expect(response.status).toBe(201);
    expect(response.body.data.organization).toMatchObject({
      name: 'Acme Services',
      description: 'Main org',
      status: 'ACTIVE',
    });
    expect(response.body.data.organization).not.toHaveProperty('transferLockId');
    expect(response.body.data.organization).not.toHaveProperty('transferLockAt');
    expect(response.body.data.membership.role).toBe('OWNER');

    expect(await Organization.countDocuments({})).toBe(1);
    expect(await Membership.countDocuments({ role: 'OWNER', status: 'ACTIVE' })).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'organization.created' })).toBe(1);
  });

  it('rolls back organization creation when audit writing fails', async () => {
    const owner = await createUser();
    const spy = jest.spyOn(auditService, 'record').mockRejectedValueOnce(new Error('audit failed'));

    const response = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({ name: 'Rollback Org' });

    expect(response.status).toBe(500);
    expect(spy).toHaveBeenCalled();
    expect(await Organization.countDocuments({})).toBe(0);
    expect(await Membership.countDocuments({})).toBe(0);
    expect(await AuditLog.countDocuments({})).toBe(0);
  });

  it('lists only organizations with active membership', async () => {
    const user = await createUser();
    const other = await createUser();

    for (const name of ['Org One', 'Org Two']) {
      await request(app).post('/api/organizations').set(bearer(user, env)).send({ name });
    }
    await request(app)
      .post('/api/organizations')
      .set(bearer(other, env))
      .send({ name: 'Other Org' });

    const mine = await request(app).get('/api/organizations').set(bearer(user, env));
    expect(mine.status).toBe(200);
    expect(mine.body.data.total).toBe(2);
    expect(mine.body.data.items.map((item) => item.name)).toEqual(
      expect.arrayContaining(['Org One', 'Org Two']),
    );
    expect(mine.body.data.items.map((item) => item.name)).not.toContain('Other Org');
  });

  it('allows OWNER and ADMIN updates but rejects REPORTER updates', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const reporter = await createUser();

    const created = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({ name: 'Permissions Org' });
    const organizationId = created.body.data.organization.id;

    await addMember({ _id: organizationId }, admin, 'ADMIN');
    await addMember({ _id: organizationId }, reporter, 'REPORTER');

    const byAdmin = await request(app)
      .patch(`/api/organizations/${organizationId}`)
      .set(bearer(admin, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ description: 'Updated by admin' });
    expect(byAdmin.status).toBe(200);

    const byReporter = await request(app)
      .patch(`/api/organizations/${organizationId}`)
      .set(bearer(reporter, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ description: 'Nope' });
    expect(byReporter.status).toBe(403);
  });

  it('rejects slug in update payloads', async () => {
    const owner = await createUser();
    const created = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({ name: 'Immutable Slug Org' });
    const organizationId = created.body.data.organization.id;

    const response = await request(app)
      .patch(`/api/organizations/${organizationId}`)
      .set(bearer(owner, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ slug: 'changed' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows only OWNER to archive and blocks archived organizations', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const created = await request(app)
      .post('/api/organizations')
      .set(bearer(owner, env))
      .send({ name: 'Archive Org' });
    const organizationId = created.body.data.organization.id;

    await addMember({ _id: organizationId }, admin, 'ADMIN');

    const denied = await request(app)
      .post(`/api/organizations/${organizationId}/archive`)
      .set(bearer(admin, env))
      .set('Origin', TRUSTED_ORIGIN);
    expect(denied.status).toBe(403);

    const archived = await request(app)
      .post(`/api/organizations/${organizationId}/archive`)
      .set(bearer(owner, env))
      .set('Origin', TRUSTED_ORIGIN);
    expect(archived.status).toBe(200);
    expect(archived.body.data.organization.status).toBe('ARCHIVED');

    const blocked = await request(app)
      .get(`/api/organizations/${organizationId}`)
      .set(bearer(owner, env));
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ORGANIZATION_ARCHIVED');
  });

  it('denies cross-organization detail access', async () => {
    const user = await createUser();
    const other = await createUser();

    const created = await request(app)
      .post('/api/organizations')
      .set(bearer(user, env))
      .send({ name: 'Private Org' });
    const organizationId = created.body.data.organization.id;

    const response = await request(app)
      .get(`/api/organizations/${organizationId}`)
      .set(bearer(other, env));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

const { randomUUID } = require('node:crypto');
const { Types } = require('mongoose');

const { startTestDb } = require('../helpers/testDb');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const Invitation = require('../../src/models/invitation.model');
const AuditLog = require('../../src/models/auditLog.model');
const { ensureCriticalIndexes, verifyCriticalIndexes } = require('../../src/config/indexes');

function objectId() {
  return new Types.ObjectId();
}

function organizationData(overrides = {}) {
  return {
    name: 'Test Organization',
    slug: `org-${randomUUID()}`,
    createdBy: objectId(),
    ...overrides,
  };
}

function invitationData(overrides = {}) {
  return {
    organizationId: objectId(),
    invitedEmail: `invite-${randomUUID()}@example.com`,
    invitedBy: objectId(),
    intendedRole: 'REPORTER',
    tokenHash: `hash-${randomUUID()}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}

describe('Phase 3 models and critical indexes', () => {
  let database;
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([Organization.init(), Membership.init(), Invitation.init(), AuditLog.init()]);
  }, 120000);

  afterAll(async () => {
    if (database) {
      await database.stop();
    }
  }, 30000);

  beforeEach(async () => {
    await Promise.all([
      Organization.deleteMany({}),
      Membership.deleteMany({}),
      Invitation.deleteMany({}),
      AuditLog.collection.deleteMany({}),
    ]);
  });

  it('enforces organization slug uniqueness and keeps slug immutable', async () => {
    const organization = await Organization.create(organizationData({ slug: 'unique-slug' }));

    organization.slug = 'changed-slug';
    await organization.save();

    const stored = await Organization.findById(organization._id);
    expect(stored.slug).toBe('unique-slug');

    await expect(
      Organization.create(organizationData({ slug: 'unique-slug' })),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('excludes transfer-lock fields from public organization responses', async () => {
    const organization = await Organization.create(organizationData());
    organization.transferLockId = 'lock-id';
    organization.transferLockAt = new Date();

    const publicOrganization = organization.toPublic();
    expect(publicOrganization).not.toHaveProperty('transferLockId');
    expect(publicOrganization).not.toHaveProperty('transferLockAt');
    expect(publicOrganization.slug).toBe(organization.slug);
  });

  it('enforces one membership per organization and user', async () => {
    const organizationId = objectId();
    const userId = objectId();

    await Membership.create({ organizationId, userId, role: 'REPORTER' });

    await expect(
      Membership.create({ organizationId, userId, role: 'ADMIN' }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      Membership.create({
        organizationId,
        userId: objectId(),
        role: 'TECHNICIAN',
      }),
    ).rejects.toThrow();
  });

  it('allows only one active OWNER per organization', async () => {
    const organizationId = objectId();

    await Membership.create({
      organizationId,
      userId: objectId(),
      role: 'OWNER',
      status: 'ACTIVE',
    });

    await expect(
      Membership.create({
        organizationId,
        userId: objectId(),
        role: 'OWNER',
        status: 'ACTIVE',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      Membership.create({
        organizationId,
        userId: objectId(),
        role: 'OWNER',
        status: 'REMOVED',
      }),
    ).resolves.toBeDefined();
  });

  it('enforces invitation tokenHash uniqueness', async () => {
    const tokenHash = `shared-${randomUUID()}`;
    await Invitation.create(invitationData({ tokenHash }));

    await expect(Invitation.create(invitationData({ tokenHash }))).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('allows only one pending invitation per organization and normalized email', async () => {
    const organizationId = objectId();

    await Invitation.create(
      invitationData({
        organizationId,
        invitedEmail: 'User@Example.com',
        status: 'PENDING',
      }),
    );

    await expect(
      Invitation.create(
        invitationData({
          organizationId,
          invitedEmail: ' user@example.com ',
          status: 'PENDING',
        }),
      ),
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      Invitation.create(
        invitationData({
          organizationId,
          invitedEmail: 'user@example.com',
          status: 'ACCEPTED',
        }),
      ),
    ).resolves.toBeDefined();
  });

  it('rejects OWNER as an invitation role', async () => {
    const invitation = new Invitation(invitationData({ intendedRole: 'OWNER' }));

    await expect(invitation.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({ intendedRole: expect.anything() }),
    });
  });

  it('keeps AuditLog append-only at the application level', async () => {
    expect(AuditLog.schema.options.timestamps).toEqual({ createdAt: true, updatedAt: false });
    expect(Object.keys(AuditLog.schema.paths)).not.toContain('updatedAt');

    const customMethods = [
      ...Object.keys(AuditLog.schema.methods),
      ...Object.keys(AuditLog.schema.statics),
    ];
    expect(customMethods.some((name) => /update|delete|remove/i.test(name))).toBe(false);

    const entry = await AuditLog.create({
      organizationId: objectId(),
      actorId: objectId(),
      action: 'organization.created',
      targetType: 'Organization',
      targetId: objectId(),
    });
    const stored = await AuditLog.findById(entry._id);
    expect(stored.toObject()).not.toHaveProperty('updatedAt');
  });

  it('verifies all critical indexes successfully', async () => {
    const summary = await ensureCriticalIndexes(logger);

    expect(summary).toEqual(
      expect.arrayContaining([
        { model: 'Organization', verified: 5 },
        { model: 'Membership', verified: 4 },
        { model: 'Invitation', verified: 4 },
        { model: 'AuditLog', verified: 3 },
      ]),
    );
  });

  it('fails visibly when a critical index is missing or has conflicting options', () => {
    const model = { modelName: 'FakeModel' };
    const specs = [{ keys: { email: 1 }, options: { unique: true } }];

    expect(() => verifyCriticalIndexes(model, specs, [])).toThrow(/Missing critical index/);
    expect(() =>
      verifyCriticalIndexes(model, specs, [{ key: { email: 1 }, unique: false }]),
    ).toThrow(/options do not match/);
  });
});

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
  TRUSTED_ORIGIN,
} = require('../helpers/organizationHelper');
const User = require('../../src/models/user.model');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const Invitation = require('../../src/models/invitation.model');
const AuditLog = require('../../src/models/auditLog.model');
const { hashOpaqueToken } = require('../../src/utils/tokenCrypto');

describe('invitations', () => {
  let database;
  let app;
  const env = makeTestEnv();

  beforeAll(async () => {
    database = await startTestDb();
    await Promise.all([
      User.init(),
      Organization.init(),
      Membership.init(),
      Invitation.init(),
      AuditLog.init(),
    ]);
  }, 120000);

  afterAll(async () => {
    if (database) await database.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env });
    await resetOrgDb();
  });

  function invite(organization, owner, email, role = 'REPORTER') {
    return request(app)
      .post(`/api/organizations/${organization._id}/invitations`)
      .set(bearer(owner, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ email, role });
  }

  it('creates an invitation without exposing tokenHash', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);

    const response = await invite(organization, owner, 'invitee@example.com', 'ADMIN');

    expect(response.status).toBe(201);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data.invitation).not.toHaveProperty('tokenHash');
    expect(response.body.data.invitation.status).toBe('PENDING');
    expect(await AuditLog.countDocuments({ action: 'invitation.created' })).toBe(1);

    const stored = await Invitation.findOne({ organizationId: organization._id });
    expect(stored.tokenHash).toBe(hashOpaqueToken(response.body.data.token));
    expect(stored.tokenHash).not.toBe(response.body.data.token);
  });

  it('does not return the token in production', async () => {
    const productionEnv = makeTestEnv({ NODE_ENV: 'production' });
    const productionApp = createTestApp({ env: productionEnv });
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);

    const response = await request(productionApp)
      .post(`/api/organizations/${organization._id}/invitations`)
      .set(bearer(owner, productionEnv))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ email: 'prod-invitee@example.com', role: 'REPORTER' });

    expect(response.status).toBe(201);
    expect(response.body.data).not.toHaveProperty('token');
  });

  it('rejects duplicate pending invitations', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await invite(organization, owner, 'duplicate@example.com');

    const duplicate = await invite(organization, owner, 'DUPLICATE@example.com');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');
  });

  it('expires stale pending invitations before creating a new one', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await Invitation.create({
      organizationId: organization._id,
      invitedEmail: 'stale@example.com',
      invitedBy: owner._id,
      intendedRole: 'REPORTER',
      status: 'PENDING',
      tokenHash: hashOpaqueToken('stale-token'),
      expiresAt: new Date(Date.now() - 1000),
    });

    const response = await invite(organization, owner, 'stale@example.com');

    expect(response.status).toBe(201);
    const stale = await Invitation.findOne({
      invitedEmail: 'stale@example.com',
      status: 'EXPIRED',
    });
    expect(stale).not.toBeNull();
  });

  it('rejects OWNER as an invitation role', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);

    const response = await invite(organization, owner, 'owner-invite@example.com', 'OWNER');
    expect(response.status).toBe(400);
  });

  it('rejects acceptance when the authenticated email does not match', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invited = await invite(organization, owner, 'matching@example.com');
    const wrongUser = await createUser({ email: 'wrong@example.com' });

    const response = await request(app)
      .post('/api/invitations/accept')
      .set(bearer(wrongUser, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ token: invited.body.data.token });

    expect(response.status).toBe(403);
  });

  it('accepts an invitation and creates exactly one membership', async () => {
    const owner = await createUser();
    const admin = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    await addMember(organization, admin, 'ADMIN');
    const invitee = await createUser({ email: 'new-member@example.com' });

    const byAdmin = await invite(organization, admin, invitee.email, 'REPORTER');
    expect(byAdmin.status).toBe(403);

    const techInvite = await invite(organization, owner, invitee.email, 'TECHNICIAN');
    expect(techInvite.status).toBe(400);

    const invited = await invite(organization, owner, invitee.email, 'REPORTER');

    const response = await request(app)
      .post('/api/invitations/accept')
      .set(bearer(invitee, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ token: invited.body.data.token });

    expect(response.status).toBe(200);
    expect(response.body.data.membership.role).toBe('REPORTER');
    expect(
      await Membership.countDocuments({ organizationId: organization._id, userId: invitee._id }),
    ).toBe(1);

    const replay = await request(app)
      .post('/api/invitations/accept')
      .set(bearer(invitee, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ token: invited.body.data.token });
    expect(replay.status).toBe(409);
  });

  it('reactivates a REMOVED membership on acceptance', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invitee = await createUser({ email: 'reactivate@example.com' });
    const membership = await addMember(organization, invitee, 'REPORTER', 'REMOVED');
    const invited = await invite(organization, owner, invitee.email, 'ADMIN');

    const response = await request(app)
      .post('/api/invitations/accept')
      .set(bearer(invitee, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ token: invited.body.data.token });

    expect(response.status).toBe(200);
    const stored = await Membership.findById(membership._id);
    expect(stored.status).toBe('ACTIVE');
    expect(stored.role).toBe('ADMIN');
    expect(
      await Membership.countDocuments({ organizationId: organization._id, userId: invitee._id }),
    ).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'membership.reactivated' })).toBe(1);
  });

  it('allows only one concurrent acceptance of the same invitation', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invitee = await createUser({ email: 'race@example.com' });
    const invited = await invite(organization, owner, invitee.email);

    const responses = await Promise.all([
      request(app)
        .post('/api/invitations/accept')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token: invited.body.data.token }),
      request(app)
        .post('/api/invitations/accept')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token: invited.body.data.token }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(
      await Membership.countDocuments({ organizationId: organization._id, userId: invitee._id }),
    ).toBe(1);
  });

  it('rejects and revokes invitations and hides token hashes in list', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const rejectUser = await createUser({ email: 'reject@example.com' });
    const revokeUser = await createUser({ email: 'revoke@example.com' });
    const rejected = await invite(organization, owner, rejectUser.email);
    const revoked = await invite(organization, owner, revokeUser.email);

    const rejectResponse = await request(app)
      .post('/api/invitations/reject')
      .set(bearer(rejectUser, env))
      .set('Origin', TRUSTED_ORIGIN)
      .send({ token: rejected.body.data.token });
    expect(rejectResponse.status).toBe(200);

    const revokeResponse = await request(app)
      .delete(
        `/api/organizations/${organization._id}/invitations/${revoked.body.data.invitation.id}`,
      )
      .set(bearer(owner, env));
    expect(revokeResponse.status).toBe(200);

    const list = await request(app)
      .get(`/api/organizations/${organization._id}/invitations`)
      .set(bearer(owner, env));
    expect(list.status).toBe(200);
    for (const item of list.body.data.items) {
      expect(item).not.toHaveProperty('tokenHash');
    }
  });

  it('denies invitation operations across organizations', async () => {
    const owner = await createUser();
    const otherOwner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const otherOrganization = await createOrganizationWithOwner(otherOwner);
    const invitation = await invite(otherOrganization, otherOwner, 'cross@example.com');

    const response = await request(app)
      .delete(
        `/api/organizations/${organization._id}/invitations/${invitation.body.data.invitation.id}`,
      )
      .set(bearer(owner, env));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('allows only one terminal state when revoke races accept', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invitee = await createUser({ email: 'revoke-race-accept@example.com' });
    const invitation = await invite(organization, owner, invitee.email);

    const responses = await Promise.all([
      request(app)
        .post('/api/invitations/accept')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token: invitation.body.data.token }),
      request(app)
        .delete(
          `/api/organizations/${organization._id}/invitations/${invitation.body.data.invitation.id}`,
        )
        .set(bearer(owner, env)),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses[0]).toBe(200);
    expect([403, 409]).toContain(statuses[1]);

    const stored = await Invitation.findById(invitation.body.data.invitation.id);
    expect(['ACCEPTED', 'REVOKED']).toContain(stored.status);

    const membershipCount = await Membership.countDocuments({
      organizationId: organization._id,
      userId: invitee._id,
    });
    expect(membershipCount).toBe(stored.status === 'ACCEPTED' ? 1 : 0);

    const auditActions = await AuditLog.distinct('action', { organizationId: organization._id });
    if (stored.status === 'ACCEPTED') {
      expect(auditActions).toContain('invitation.accepted');
      expect(auditActions).not.toContain('invitation.revoked');
    } else {
      expect(auditActions).toContain('invitation.revoked');
      expect(auditActions).not.toContain('invitation.accepted');
    }
  });

  it('allows only one terminal state when revoke races reject', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invitee = await createUser({ email: 'revoke-race-reject@example.com' });
    const invitation = await invite(organization, owner, invitee.email);

    const responses = await Promise.all([
      request(app)
        .post('/api/invitations/reject')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token: invitation.body.data.token }),
      request(app)
        .delete(
          `/api/organizations/${organization._id}/invitations/${invitation.body.data.invitation.id}`,
        )
        .set(bearer(owner, env)),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses[0]).toBe(200);
    expect(409).toBe(statuses[1]);

    const stored = await Invitation.findById(invitation.body.data.invitation.id);
    expect(['REJECTED', 'REVOKED']).toContain(stored.status);

    const auditActions = await AuditLog.distinct('action', { organizationId: organization._id });
    if (stored.status === 'REJECTED') {
      expect(auditActions).toContain('invitation.rejected');
      expect(auditActions).not.toContain('invitation.revoked');
    } else {
      expect(auditActions).toContain('invitation.revoked');
      expect(auditActions).not.toContain('invitation.rejected');
    }
  });

  it('does not persist EXPIRED status from the acceptance path', async () => {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    const invitee = await createUser({ email: 'expired-path@example.com' });
    const token = 'expired-invitation-token';
    await Invitation.create({
      organizationId: organization._id,
      invitedEmail: invitee.email,
      invitedBy: owner._id,
      intendedRole: 'REPORTER',
      status: 'PENDING',
      tokenHash: hashOpaqueToken(token),
      expiresAt: new Date(Date.now() - 1000),
    });

    const responses = await Promise.all([
      request(app)
        .post('/api/invitations/accept')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token }),
      request(app)
        .post('/api/invitations/accept')
        .set(bearer(invitee, env))
        .set('Origin', TRUSTED_ORIGIN)
        .send({ token }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([409, 409]);
    const stored = await Invitation.findOne({ tokenHash: hashOpaqueToken(token) });
    expect(stored.status).toBe('PENDING');
    expect(
      await Membership.countDocuments({ organizationId: organization._id, userId: invitee._id }),
    ).toBe(0);
    expect(await AuditLog.countDocuments({ organizationId: organization._id })).toBe(0);
  });
});

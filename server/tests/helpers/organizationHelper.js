const { randomUUID } = require('node:crypto');

const User = require('../../src/models/user.model');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const Invitation = require('../../src/models/invitation.model');
const AuditLog = require('../../src/models/auditLog.model');
const tokenService = require('../../src/services/token.service');

const TRUSTED_ORIGIN = 'http://localhost:5173';

async function resetOrgDb() {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    Membership.deleteMany({}),
    Invitation.deleteMany({}),
    AuditLog.collection.deleteMany({}),
  ]);
}

async function createUser(overrides = {}) {
  return User.create({
    name: 'Organization User',
    email: `org-${randomUUID()}@example.com`,
    passwordHash: 'test-hash',
    ...overrides,
  });
}

function bearer(userOrToken, env) {
  const token =
    typeof userOrToken === 'string' ? userOrToken : tokenService.issueAccessToken(userOrToken, env);
  return {
    Authorization: `Bearer ${token}`,
    Origin: TRUSTED_ORIGIN,
  };
}

function uniqueSlug() {
  return `org-${randomUUID()}`;
}

async function createOrganizationWithOwner(owner, overrides = {}) {
  const organization = await Organization.create({
    name: 'Fixture Organization',
    slug: uniqueSlug(),
    createdBy: owner._id,
    status: 'ACTIVE',
    ...overrides,
  });
  await Membership.create({
    organizationId: organization._id,
    userId: owner._id,
    role: 'OWNER',
    status: 'ACTIVE',
    joinedAt: new Date(),
  });
  return organization;
}

async function addMember(organization, user, role, status = 'ACTIVE') {
  return Membership.create({
    organizationId: organization._id,
    userId: user._id,
    role,
    status,
    joinedAt: new Date(),
  });
}

module.exports = {
  TRUSTED_ORIGIN,
  resetOrgDb,
  createUser,
  bearer,
  uniqueSlug,
  createOrganizationWithOwner,
  addMember,
};

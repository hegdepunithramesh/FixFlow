const jwt = require('jsonwebtoken');
const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { TRUSTED_ORIGIN, login, uniqueEmail } = require('../helpers/authHelper');
const {
  resetOrgDb,
  createUser,
  createOrganizationWithOwner,
} = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const User = require('../../src/models/user.model');
const Organization = require('../../src/models/organization.model');
const Membership = require('../../src/models/membership.model');
const AdminJoinRequest = require('../../src/models/adminJoinRequest.model');
const TechnicianProfile = require('../../src/models/technicianProfile.model');
const PlatformAdmin = require('../../src/models/platformAdmin.model');
const { bootstrapSuperAdminByEmail } = require('../../scripts/bootstrapSuperAdmin');
const { hashJoinCode } = require('../../src/utils/joinCode');
const organizationService = require('../../src/services/organization.service');

describe('Four-path transactional registration and /api/auth/me capabilities', () => {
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
      AdminJoinRequest.deleteMany({}),
      TechnicianProfile.deleteMany({}),
      PlatformAdmin.deleteMany({}),
    ]);
  });

  it('rejects SUPER_ADMIN onboardingPath', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({
        onboardingPath: 'SUPER_ADMIN',
        name: 'Bad Actor',
        email: uniqueEmail(),
        password: 'Password123!',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('registers OWNER transactionally without auto-login and exposes capabilities on /auth/me', async () => {
    const email = uniqueEmail();
    const response = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({
        onboardingPath: 'OWNER',
        name: 'Campus Owner',
        email,
        phone: '+14155550101',
        password: 'Password123!',
        organization: {
          name: 'Apex College',
          type: 'college',
          address: '100 Main St',
          city: 'Austin',
          state: 'TX',
          pinCode: '78701',
          visibility: 'PUBLIC',
          joining: { directJoiningEnabled: true, requireJoinCode: false },
        },
      });

    expect(response.status).toBe(201);
    expect(response.body.data).not.toHaveProperty('accessToken');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body.data.onboarding.path).toBe('OWNER');
    expect(response.body.data.onboarding.membership.role).toBe('OWNER');

    const loginRes = await login(app, email);
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken;
    const decoded = jwt.decode(token);
    expect(Object.keys(decoded).sort()).toEqual(['exp', 'iat', 'jti', 'sub', 'ver']);

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.capabilities.isPlatformAdmin).toBe(false);
    expect(meRes.body.data.capabilities.memberships).toHaveLength(1);
    expect(meRes.body.data.capabilities.memberships[0].role).toBe('OWNER');
  });

  it('registers ADMIN with a PENDING AdminJoinRequest and rolls back User if org is missing', async () => {
    const owner = await createUser();
    const org = await createOrganizationWithOwner(owner);
    const badEmail = uniqueEmail();

    const rolledBack = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({
        onboardingPath: 'ADMIN',
        name: 'Missing Org Admin',
        email: badEmail,
        phone: '+14155550102',
        password: 'Password123!',
        organizationId: '507f1f77bcf86cd799439011',
        reason: 'Operations',
      });
    expect(rolledBack.status).toBe(404);
    expect(await User.findOne({ email: badEmail })).toBeNull();

    const email = uniqueEmail();
    const ok = await request(app).post('/api/auth/register').set('Origin', TRUSTED_ORIGIN).send({
      onboardingPath: 'ADMIN',
      name: 'Pending Admin',
      email,
      phone: '+14155550103',
      password: 'Password123!',
      organizationId: org._id.toString(),
      reason: 'Operations lead',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.onboarding.adminJoinRequest.status).toBe('PENDING');
    expect(await Membership.countDocuments({ userId: ok.body.data.user.id })).toBe(0);
  });

  it('registers REPORTER with immediate join when allowed and rolls back on disallowed join', async () => {
    const owner = await createUser();
    const openOrg = await createOrganizationWithOwner(owner, {
      visibility: 'PUBLIC',
      joining: { directJoiningEnabled: true, requireJoinCode: false },
    });
    const closedOrg = await createOrganizationWithOwner(owner, {
      visibility: 'PRIVATE',
      joining: { directJoiningEnabled: false, requireJoinCode: false },
    });

    const failedEmail = uniqueEmail();
    const failed = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({
        onboardingPath: 'REPORTER',
        name: 'Blocked Reporter',
        email: failedEmail,
        phone: '+14155550104',
        password: 'Password123!',
        organizationId: closedOrg._id.toString(),
      });
    expect(failed.status).toBe(403);
    expect(await User.findOne({ email: failedEmail })).toBeNull();

    const okEmail = uniqueEmail();
    const ok = await request(app).post('/api/auth/register').set('Origin', TRUSTED_ORIGIN).send({
      onboardingPath: 'REPORTER',
      name: 'Joined Reporter',
      email: okEmail,
      phone: '+14155550105',
      password: 'Password123!',
      organizationId: openOrg._id.toString(),
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.onboarding.joined).toBe(true);
    expect(ok.body.data.onboarding.membership.role).toBe('REPORTER');
  });

  it('registers TECHNICIAN with PENDING_VERIFICATION profile and reflects capabilities in /auth/me', async () => {
    const email = uniqueEmail();
    const response = await request(app)
      .post('/api/auth/register')
      .set('Origin', TRUSTED_ORIGIN)
      .send({
        onboardingPath: 'TECHNICIAN',
        name: 'Field Tech',
        email,
        phone: '+14155550106',
        password: 'Password123!',
        specializations: ['Electrical', 'AC/Refrigeration'],
        skills: ['HVAC', 'Wiring'],
        experienceYears: 5,
        description: 'Experienced commercial electrician and HVAC specialist.',
        currentLocation: { city: 'Bengaluru', state: 'KA', pinCode: '560001' },
        serviceAreas: ['Bengaluru Central', 'Indiranagar'],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.onboarding.technicianProfile.verificationStatus).toBe(
      'PENDING_VERIFICATION',
    );
    expect(await Membership.countDocuments({ userId: response.body.data.user.id })).toBe(0);

    await bootstrapSuperAdminByEmail({ email });
    const loginRes = await login(app, email);
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.capabilities.isPlatformAdmin).toBe(true);
    expect(meRes.body.data.capabilities.technicianProfile.verificationStatus).toBe(
      'PENDING_VERIFICATION',
    );
    expect(await Organization.countDocuments({})).toBe(0);
  });

  describe('mandatory Reporter organization selection', () => {
    function reporterBody(overrides = {}) {
      return {
        onboardingPath: 'REPORTER',
        name: 'Joining Reporter',
        email: uniqueEmail(),
        password: 'Password123!',
        ...overrides,
      };
    }

    async function registerReporter(overrides = {}) {
      const body = reporterBody(overrides);
      const response = await request(app)
        .post('/api/auth/register')
        .set('Origin', TRUSTED_ORIGIN)
        .send(body);
      return { response, body };
    }

    async function makeOrg(overrides = {}) {
      const owner = await createUser();
      return createOrganizationWithOwner(owner, overrides);
    }

    it('rejects registration without organizationId and persists no User or Membership', async () => {
      const { response, body } = await registerReporter();
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects an invalid organizationId with a validation error and persists nothing', async () => {
      const { response, body } = await registerReporter({ organizationId: 'not-an-object-id' });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects a nonexistent organization and persists nothing', async () => {
      const { response, body } = await registerReporter({
        organizationId: '507f1f77bcf86cd799439011',
      });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects an archived organization and persists nothing', async () => {
      const org = await makeOrg({ status: 'ARCHIVED' });
      const { response, body } = await registerReporter({ organizationId: org._id.toString() });
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('ORGANIZATION_ARCHIVED');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects an organization with direct joining disabled and persists nothing', async () => {
      const org = await makeOrg({ visibility: 'PUBLIC' });
      const { response, body } = await registerReporter({ organizationId: org._id.toString() });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('JOIN_NOT_ALLOWED');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects a missing join code when the organization requires one and persists nothing', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: {
          directJoiningEnabled: true,
          requireJoinCode: true,
          joinCodeHash: hashJoinCode('VALID123'),
          joinCodeRotatedAt: new Date(),
        },
      });
      const { response, body } = await registerReporter({ organizationId: org._id.toString() });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('JOIN_CODE_INVALID');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('rejects an invalid join code and persists nothing', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: {
          directJoiningEnabled: true,
          requireJoinCode: true,
          joinCodeHash: hashJoinCode('VALID123'),
          joinCodeRotatedAt: new Date(),
        },
      });
      const { response, body } = await registerReporter({
        organizationId: org._id.toString(),
        joinCode: 'WRONG123',
      });
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('JOIN_CODE_INVALID');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });

    it('allows registration with a valid join code and creates an active REPORTER membership', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: {
          directJoiningEnabled: true,
          requireJoinCode: true,
          joinCodeHash: hashJoinCode('VALID123'),
          joinCodeRotatedAt: new Date(),
        },
      });
      const { response, body } = await registerReporter({
        organizationId: org._id.toString(),
        joinCode: 'VALID123',
      });
      expect(response.status).toBe(201);
      expect(response.body.data.onboarding).toMatchObject({ path: 'REPORTER', joined: true });

      const user = await User.findOne({ email: body.email });
      expect(user).not.toBeNull();
      const memberships = await Membership.find({ userId: user._id });
      expect(memberships).toHaveLength(1);
      expect(memberships[0]).toMatchObject({
        organizationId: org._id,
        role: 'REPORTER',
        status: 'ACTIVE',
      });
      expect(await User.countDocuments({ email: body.email })).toBe(1);
      expect(await Membership.countDocuments({ organizationId: org._id, role: 'REPORTER' })).toBe(
        1,
      );
      expect(JSON.stringify(response.body)).not.toContain('joinCodeHash');
    });

    it('creates exactly one User and one active REPORTER Membership on a valid direct join', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      });
      const usersBefore = await User.countDocuments({});
      const membershipsBefore = await Membership.countDocuments({});
      const { response, body } = await registerReporter({ organizationId: org._id.toString() });
      expect(response.status).toBe(201);

      expect(await User.countDocuments({})).toBe(usersBefore + 1);
      expect(await Membership.countDocuments({})).toBe(membershipsBefore + 1);
      const membership = await Membership.findOne({
        organizationId: org._id,
        role: 'REPORTER',
      }).lean();
      expect(membership.role).toBe('REPORTER');
      expect(membership.status).toBe('ACTIVE');
      expect(membership.userId.toString()).toBe(
        (await User.findOne({ email: body.email }))._id.toString(),
      );
    });

    it('rolls back the User and Membership when joining fails after User creation', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      });
      const usersBefore = await User.countDocuments({});
      const membershipsBefore = await Membership.countDocuments({});
      const spy = jest
        .spyOn(organizationService, 'joinOrganizationInSession')
        .mockRejectedValueOnce(new Error('join failed'));

      try {
        const { response, body } = await registerReporter({ organizationId: org._id.toString() });
        expect(response.status).toBe(500);
        expect(await User.findOne({ email: body.email })).toBeNull();
        expect(await User.countDocuments({})).toBe(usersBefore);
        expect(await Membership.countDocuments({})).toBe(membershipsBefore);
      } finally {
        spy.mockRestore();
      }
    });

    it('does not issue tokens or set a refresh cookie on Reporter registration', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      });
      const { response } = await registerReporter({ organizationId: org._id.toString() });
      expect(response.status).toBe(201);
      expect(response.body.data).not.toHaveProperty('accessToken');
      expect(response.body.data).not.toHaveProperty('refreshToken');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('never trusts a client-supplied role on Reporter registration', async () => {
      const org = await makeOrg({
        visibility: 'PUBLIC',
        joining: { directJoiningEnabled: true, requireJoinCode: false },
      });
      const { response, body } = await registerReporter({
        organizationId: org._id.toString(),
        role: 'OWNER',
      });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await User.findOne({ email: body.email })).toBeNull();
      expect(await Membership.countDocuments({ role: 'REPORTER' })).toBe(0);
    });
  });
});

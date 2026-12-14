const request = require('supertest');

const { startTestDb } = require('../helpers/testDb');
const { createTestApp } = require('../helpers/app');
const { makeTestEnv } = require('../helpers/testEnv');
const {
  TRUSTED_ORIGIN,
  resetOrgDb,
  createUser,
  createOrganizationWithOwner,
  addMember,
  bearer,
} = require('../helpers/organizationHelper');
const { ensureCriticalIndexes } = require('../../src/config/indexes');
const Issue = require('../../src/models/issue.model');
const TechnicianProfile = require('../../src/models/technicianProfile.model');
const PlatformAdmin = require('../../src/models/platformAdmin.model');

describe('Issue management', () => {
  let db;
  let env;
  let app;

  beforeAll(async () => {
    db = await startTestDb();
    await ensureCriticalIndexes();
    env = makeTestEnv();
  }, 120000);

  afterAll(async () => {
    await db?.stop();
  }, 30000);

  beforeEach(async () => {
    app = createTestApp({ env });
    await Promise.all([
      resetOrgDb(),
      Issue.deleteMany({}),
      TechnicianProfile.deleteMany({}),
      PlatformAdmin.deleteMany({}),
    ]);
  });

  async function makeOwner() {
    const owner = await createUser();
    const organization = await createOrganizationWithOwner(owner);
    return { owner, organization };
  }

  async function makeMember(organization, role) {
    const user = await createUser();
    await addMember(organization, user, role);
    return user;
  }

  async function makeTechnician(overrides = {}) {
    const user = await createUser();
    const profile = await TechnicianProfile.create({
      userId: user._id,
      specializations: ['Electrical'],
      skills: ['Wiring'],
      experienceYears: 4,
      description: 'Experienced field technician.',
      currentLocation: { city: 'Austin', state: 'TX', pinCode: '78701' },
      serviceAreas: ['Central'],
      availability: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      ...overrides,
    });
    return { profile, user };
  }

  function createIssueAs(user, organization, overrides = {}) {
    return request(app)
      .post(`/api/organizations/${organization._id}/issues`)
      .set(bearer(user, env))
      .send({
        title: 'Leaking kitchen tap',
        description: 'The kitchen tap is leaking continuously.',
        category: 'PLUMBING',
        priority: 'HIGH',
        ...overrides,
      });
  }

  function listIssuesAs(user, organization, query = '') {
    return request(app)
      .get(`/api/organizations/${organization._id}/issues${query}`)
      .set(bearer(user, env));
  }

  function getIssueAs(user, organization, issueId) {
    return request(app)
      .get(`/api/organizations/${organization._id}/issues/${issueId}`)
      .set(bearer(user, env));
  }

  it('creates an issue with organization-scoped number and derived reporter', async () => {
    const { owner, organization } = await makeOwner();
    const response = await createIssueAs(owner, organization);

    expect(response.status).toBe(201);
    expect(response.body.data.issue).toMatchObject({
      issueNumber: 1,
      status: 'OPEN',
      category: 'PLUMBING',
      priority: 'HIGH',
      reporterId: owner._id.toString(),
      organizationId: organization._id.toString(),
      assignedTechnicianId: null,
    });
    expect(await Issue.countDocuments({ organizationId: organization._id })).toBe(1);
  });

  it('rejects invalid issue input and does not persist anything', async () => {
    const { owner, organization } = await makeOwner();
    const response = await createIssueAs(owner, organization, { title: 'x', category: 'INVALID' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Issue.countDocuments({})).toBe(0);
  });

  it('rejects unauthenticated and non-member issue creation', async () => {
    const { organization } = await makeOwner();
    const stranger = await createUser();

    const unauthenticated = await request(app)
      .post(`/api/organizations/${organization._id}/issues`)
      .set('Origin', TRUSTED_ORIGIN)
      .send({ title: 'Leak', description: 'A serious leak here', category: 'PLUMBING' });
    expect(unauthenticated.status).toBe(401);

    const forbidden = await createIssueAs(stranger, organization);
    expect(forbidden.status).toBe(403);
    expect(await Issue.countDocuments({})).toBe(0);
  });

  it('isolates issues between organizations', async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner();
    const created = await createIssueAs(owner, organization);

    const otherList = await listIssuesAs(other.owner, other.organization);
    expect(otherList.status).toBe(200);
    expect(otherList.body.data.items).toHaveLength(0);

    const otherDetail = await getIssueAs(
      other.owner,
      other.organization,
      created.body.data.issue.id,
    );
    expect(otherDetail.status).toBe(404);
  });

  it('limits reporters to their own issues', async () => {
    const { owner, organization } = await makeOwner();
    const reporterA = await makeMember(organization, 'REPORTER');
    const reporterB = await makeMember(organization, 'REPORTER');
    const aIssue = await createIssueAs(reporterA, organization);
    const bIssue = await createIssueAs(reporterB, organization);

    const own = await listIssuesAs(reporterA, organization);
    expect(own.body.data.items).toHaveLength(1);
    expect(own.body.data.items[0].reporterId).toBe(reporterA._id.toString());

    const otherDetail = await getIssueAs(reporterA, organization, aIssue.body.data.issue.id);
    expect(otherDetail.status).toBe(200);

    const forbidden = await getIssueAs(reporterA, organization, bIssue.body.data.issue.id);
    expect(forbidden.status).toBe(403);

    const ownerList = await listIssuesAs(owner, organization);
    expect(ownerList.body.data.total).toBe(2);
  });

  it('allows only Owners/Admins to update issue details without mass assignment', async () => {
    const { owner, organization } = await makeOwner();
    const reporter = await makeMember(organization, 'REPORTER');
    const admin = await makeMember(organization, 'ADMIN');
    const created = await createIssueAs(reporter, organization);
    const issueId = created.body.data.issue.id;

    const forbidden = await request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issueId}`)
      .set(bearer(reporter, env))
      .send({ priority: 'URGENT' });
    expect(forbidden.status).toBe(403);

    const updated = await request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issueId}`)
      .set(bearer(admin, env))
      .send({ priority: 'URGENT', category: 'ELECTRICAL' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.issue).toMatchObject({ priority: 'URGENT', category: 'ELECTRICAL' });

    const massAssignment = await request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issueId}`)
      .set(bearer(owner, env))
      .send({ reporterId: owner._id.toString(), organizationId: organization._id.toString() });
    expect(massAssignment.status).toBe(400);

    const stored = await Issue.findById(issueId);
    expect(String(stored.reporterId)).toBe(reporter._id.toString());
    expect(String(stored.organizationId)).toBe(organization._id.toString());
  });

  it('assigns only VERIFIED and AVAILABLE technicians from the same organization context', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN');
    const reporter = await makeMember(organization, 'REPORTER');
    const { profile: eligible } = await makeTechnician();
    const { profile: unverified } = await makeTechnician({
      verificationStatus: 'PENDING_VERIFICATION',
    });
    const { profile: unavailable } = await makeTechnician({ availability: 'UNAVAILABLE' });
    const created = await createIssueAs(reporter, organization);
    const issueId = created.body.data.issue.id;

    const path = `/api/organizations/${organization._id}/issues/${issueId}/assign`;
    const asReporter = await request(app)
      .post(path)
      .set(bearer(reporter, env))
      .send({ technicianId: eligible._id.toString() });
    expect(asReporter.status).toBe(403);

    const asUnverified = await request(app)
      .post(path)
      .set(bearer(owner, env))
      .send({ technicianId: unverified._id.toString() });
    expect(asUnverified.status).toBe(409);
    expect(asUnverified.body.error.code).toBe('TECHNICIAN_NOT_ELIGIBLE');

    const asUnavailable = await request(app)
      .post(path)
      .set(bearer(owner, env))
      .send({ technicianId: unavailable._id.toString() });
    expect(asUnavailable.status).toBe(409);

    const assigned = await request(app)
      .post(path)
      .set(bearer(admin, env))
      .send({ technicianId: eligible._id.toString() });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.issue.assignedTechnicianId).toBe(eligible._id.toString());

    const stored = await Issue.findById(issueId);
    expect(stored.assignmentHistory).toHaveLength(1);
    expect(stored.assignmentHistory[0].action).toBe('ASSIGNED');
    expect(String(stored.assignmentHistory[0].actorId)).toBe(admin._id.toString());

    const other = await makeOwner();
    const crossOrg = await request(app)
      .post(`/api/organizations/${other.organization._id}/issues/${issueId}/assign`)
      .set(bearer(other.owner, env))
      .send({ technicianId: eligible._id.toString() });
    expect(crossOrg.status).toBe(404);
  });

  it('grants technicians access only to issues assigned to their profile', async () => {
    const { owner, organization } = await makeOwner();
    const { profile: technician, user: technicianUser } = await makeTechnician();
    const { user: otherTechnicianUser } = await makeTechnician();
    const created = await createIssueAs(owner, organization);
    const issueId = created.body.data.issue.id;

    const beforeAssignment = await request(app)
      .get(`/api/technician/issues/${issueId}`)
      .set(bearer(technicianUser, env));
    expect(beforeAssignment.status).toBe(404);

    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issueId}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: technician._id.toString() });

    const assignedList = await request(app)
      .get('/api/technician/issues')
      .set(bearer(technicianUser, env));
    expect(assignedList.status).toBe(200);
    expect(assignedList.body.data.items).toHaveLength(1);
    expect(assignedList.body.data.items[0].id).toBe(issueId);

    const detail = await request(app)
      .get(`/api/technician/issues/${issueId}`)
      .set(bearer(technicianUser, env));
    expect(detail.status).toBe(200);

    const unrelated = await request(app)
      .get(`/api/technician/issues/${issueId}`)
      .set(bearer(otherTechnicianUser, env));
    expect(unrelated.status).toBe(404);

    const noProfile = await createUser();
    const forbidden = await request(app).get('/api/technician/issues').set(bearer(noProfile, env));
    expect(forbidden.status).toBe(403);

    const orgRoute = await listIssuesAs(technicianUser, organization);
    expect(orgRoute.status).toBe(403);
  });

  it('enforces status transitions and records history and timestamps', async () => {
    const { owner, organization } = await makeOwner();
    const reporter = await makeMember(organization, 'REPORTER');
    const created = await createIssueAs(reporter, organization);
    const issueId = created.body.data.issue.id;
    const path = `/api/organizations/${organization._id}/issues/${issueId}/status`;

    const invalid = await request(app)
      .patch(path)
      .set(bearer(owner, env))
      .send({ status: 'RESOLVED' });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const arbitrary = await request(app)
      .patch(path)
      .set(bearer(owner, env))
      .send({ status: 'ARBITRARY' });
    expect(arbitrary.status).toBe(400);

    const asReporter = await request(app)
      .patch(path)
      .set(bearer(reporter, env))
      .send({ status: 'ACKNOWLEDGED' });
    expect(asReporter.status).toBe(403);

    for (const status of ['ACKNOWLEDGED', 'IN_PROGRESS', 'ON_HOLD', 'IN_PROGRESS']) {
      const response = await request(app).patch(path).set(bearer(owner, env)).send({ status });
      expect(response.status).toBe(200);
    }

    const resolved = await request(app)
      .patch(path)
      .set(bearer(owner, env))
      .send({ status: 'RESOLVED' });
    expect(resolved.body.data.issue.resolvedAt).toBeTruthy();

    const closed = await request(app)
      .patch(path)
      .set(bearer(owner, env))
      .send({ status: 'CLOSED' });
    expect(closed.body.data.issue.closedAt).toBeTruthy();

    const reopened = await request(app)
      .patch(path)
      .set(bearer(owner, env))
      .send({ status: 'IN_PROGRESS', reason: 'Recurred' });
    expect(reopened.body.data.issue.status).toBe('IN_PROGRESS');
    expect(reopened.body.data.issue.resolvedAt).toBeNull();
    expect(reopened.body.data.issue.closedAt).toBeNull();

    const stored = await Issue.findById(issueId);
    expect(stored.statusHistory.length).toBe(7);
    expect(stored.statusHistory[stored.statusHistory.length - 1].reason).toBe('Recurred');
  });

  it('paginates organization issue lists', async () => {
    const { owner, organization } = await makeOwner();
    await createIssueAs(owner, organization);
    await createIssueAs(owner, organization, { title: 'Second issue' });
    await createIssueAs(owner, organization, { title: 'Third issue' });

    const pageTwo = await listIssuesAs(owner, organization, '?page=2&limit=2');
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.data.items).toHaveLength(1);
    expect(pageTwo.body.data.total).toBe(3);
    expect(pageTwo.body.data.totalPages).toBe(2);
  });

  it('does not grant Platform Super Admins access to organization issues without membership', async () => {
    const { owner, organization } = await makeOwner();
    const created = await createIssueAs(owner, organization);
    const superAdmin = await createUser();
    await PlatformAdmin.create({ userId: superAdmin._id, status: 'ACTIVE' });

    const list = await listIssuesAs(superAdmin, organization);
    const detail = await getIssueAs(superAdmin, organization, created.body.data.issue.id);
    expect(list.status).toBe(403);
    expect(detail.status).toBe(403);
  });

  it('searches by issue number and title and applies validated filters', async () => {
    const { owner, organization } = await makeOwner();
    const first = await createIssueAs(owner, organization, {
      title: 'Leaking kitchen tap',
      category: 'PLUMBING',
      priority: 'HIGH',
    });
    await createIssueAs(owner, organization, {
      title: 'Broken hallway socket',
      category: 'ELECTRICAL',
      priority: 'LOW',
    });

    const byNumber = await listIssuesAs(owner, organization, '?q=%231');
    expect(byNumber.status).toBe(200);
    expect(byNumber.body.data.total).toBe(1);
    expect(byNumber.body.data.items[0].id).toBe(first.body.data.issue.id);

    const byTitle = await listIssuesAs(owner, organization, '?q=hallway');
    expect(byTitle.body.data.total).toBe(1);
    expect(byTitle.body.data.items[0].title).toBe('Broken hallway socket');

    const byCategoryAndPriority = await listIssuesAs(
      owner,
      organization,
      '?category=ELECTRICAL&priority=LOW',
    );
    expect(byCategoryAndPriority.body.data.total).toBe(1);

    const unassigned = await listIssuesAs(owner, organization, '?unassigned=true');
    expect(unassigned.body.data.total).toBe(2);

    const assignedNone = await listIssuesAs(owner, organization, '?unassigned=false');
    expect(assignedNone.body.data.total).toBe(0);
  });

  it('filters by assigned technician and combines filters with pagination', async () => {
    const { owner, organization } = await makeOwner();
    const { profile: technician } = await makeTechnician();
    const first = await createIssueAs(owner, organization, { category: 'PLUMBING' });
    await createIssueAs(owner, organization, { title: 'Second leak', category: 'PLUMBING' });

    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${first.body.data.issue.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: technician._id.toString() });

    const assigned = await listIssuesAs(
      owner,
      organization,
      `?assignedTechnicianId=${technician._id}&category=PLUMBING&page=1&limit=1`,
    );
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.total).toBe(1);
    expect(assigned.body.data.items[0].id).toBe(first.body.data.issue.id);

    const notAssigned = await listIssuesAs(owner, organization, '?unassigned=true');
    expect(notAssigned.body.data.total).toBe(1);
  });

  it('rejects invalid query and pagination inputs', async () => {
    const { owner, organization } = await makeOwner();
    expect((await listIssuesAs(owner, organization, '?page=0')).status).toBe(400);
    expect((await listIssuesAs(owner, organization, '?limit=101')).status).toBe(400);
    expect((await listIssuesAs(owner, organization, '?priority=UNKNOWN')).status).toBe(400);
    expect((await listIssuesAs(owner, organization, '?assignedTechnicianId=invalid')).status).toBe(
      400,
    );
    expect((await listIssuesAs(owner, organization, '?q=')).status).toBe(400);
  });

  it('lets an assigned technician resolve only their own in-progress issue', async () => {
    const { owner, organization } = await makeOwner();
    const { profile: technician, user: technicianUser } = await makeTechnician();
    const { user: otherUser } = await makeTechnician();
    const created = await createIssueAs(owner, organization);
    const issueId = created.body.data.issue.id;

    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issueId}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: technician._id.toString() });
    await Issue.updateOne({ _id: issueId }, { $set: { status: 'IN_PROGRESS' } });

    const path = `/api/technician/issues/${issueId}/status`;
    const invalidStatus = await request(app)
      .patch(path)
      .set(bearer(technicianUser, env))
      .send({ status: 'CLOSED' });
    expect(invalidStatus.status).toBe(400);

    const otherTech = await request(app)
      .patch(path)
      .set(bearer(otherUser, env))
      .send({ status: 'RESOLVED' });
    expect(otherTech.status).toBe(404);

    const resolved = await request(app)
      .patch(path)
      .set(bearer(technicianUser, env))
      .send({ status: 'RESOLVED' });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.issue.status).toBe('RESOLVED');
    expect(resolved.body.data.issue.resolvedAt).toBeTruthy();

    const repeat = await request(app)
      .patch(path)
      .set(bearer(technicianUser, env))
      .send({ status: 'RESOLVED' });
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const otherIssue = await createIssueAs(owner, organization, { title: 'Unrelated issue' });
    const unrelated = await request(app)
      .patch(`/api/technician/issues/${otherIssue.body.data.issue.id}/status`)
      .set(bearer(technicianUser, env))
      .send({ status: 'RESOLVED' });
    expect(unrelated.status).toBe(404);

    const member = await makeMember(organization, 'REPORTER');
    const nonTechnician = await request(app)
      .patch(`/api/technician/issues/${issueId}/status`)
      .set(bearer(member, env))
      .send({ status: 'RESOLVED' });
    expect(nonTechnician.status).toBe(403);
  });
});

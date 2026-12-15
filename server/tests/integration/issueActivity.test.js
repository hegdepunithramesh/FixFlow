const request = require('supertest');
const { Types } = require('mongoose');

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
const IssueComment = require('../../src/models/issueComment.model');
const TechnicianProfile = require('../../src/models/technicianProfile.model');
const PlatformAdmin = require('../../src/models/platformAdmin.model');

describe('Issue activity timeline', () => {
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
      IssueComment.deleteMany({}),
      TechnicianProfile.deleteMany({}),
      PlatformAdmin.deleteMany({}),
    ]);
  });

  async function makeOwner(name = 'Owner One') {
    const owner = await createUser({ name });
    const organization = await createOrganizationWithOwner(owner);
    return { owner, organization };
  }

  async function makeMember(organization, role, name = 'Member One') {
    const user = await createUser({ name });
    await addMember(organization, user, role);
    return user;
  }

  async function makeTechnician(name = 'Tech One') {
    const user = await createUser({ name });
    const profile = await TechnicianProfile.create({
      userId: user._id,
      specializations: ['Electrical'],
      skills: ['Wiring'],
      experienceYears: 4,
      description: 'Experienced field technician.',
      availability: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
    });
    return { user, profile };
  }

  async function createIssue(organization, reporter, overrides = {}) {
    const response = await request(app)
      .post(`/api/organizations/${organization._id}/issues`)
      .set(bearer(reporter, env))
      .send({
        title: 'Leaking kitchen tap',
        description: 'The kitchen tap is leaking continuously.',
        category: 'PLUMBING',
        ...overrides,
      });
    expect(response.status).toBe(201);
    return response.body.data.issue;
  }

  function changeStatus(organization, user, issueId, status, reason = '') {
    return request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issueId}/status`)
      .set(bearer(user, env))
      .send({ status, reason });
  }

  async function assign(organization, user, issueId, profile) {
    const response = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issueId}/assign`)
      .set(bearer(user, env))
      .send({ technicianId: profile._id.toString() });
    expect(response.status).toBe(200);
  }

  function listAs(user, organization, issueId, query = '') {
    return request(app)
      .get(`/api/organizations/${organization._id}/issues/${issueId}/activities${query}`)
      .set(bearer(user, env));
  }

  function listAsTechnician(user, issueId, query = '') {
    return request(app)
      .get(`/api/technician/issues/${issueId}/activities${query}`)
      .set(bearer(user, env));
  }

  it('lists status changes with actor, previous/new status, reason and timestamp', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    expect((await changeStatus(organization, owner, issue.id, 'ACKNOWLEDGED')).status).toBe(200);
    expect(
      (await changeStatus(organization, owner, issue.id, 'IN_PROGRESS', 'Started work')).status,
    ).toBe(200);

    const response = await listAs(owner, organization, issue.id);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect(response.body.data.items).toHaveLength(2);
    expect(response.body.data.items[0]).toMatchObject({
      type: 'STATUS_CHANGE',
      fromStatus: 'OPEN',
      toStatus: 'ACKNOWLEDGED',
      actorId: owner._id.toString(),
      actor: { id: owner._id.toString(), name: 'Owner One' },
    });
    expect(response.body.data.items[1]).toMatchObject({
      fromStatus: 'ACKNOWLEDGED',
      toStatus: 'IN_PROGRESS',
      reason: 'Started work',
    });
    expect(response.body.data.items.every((item) => Boolean(item.at))).toBe(true);
  });

  it('lists assignment changes with previous and new technician and action', async () => {
    const { owner, organization } = await makeOwner();
    const { profile: first } = await makeTechnician('First Tech');
    const { profile: second } = await makeTechnician('Second Tech');
    const issue = await createIssue(organization, owner);
    await assign(organization, owner, issue.id, first);
    await assign(organization, owner, issue.id, second);

    const response = await listAs(owner, organization, issue.id);
    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.items[0]).toMatchObject({
      type: 'ASSIGNMENT_CHANGE',
      action: 'ASSIGNED',
      previousTechnicianId: null,
      previousTechnician: null,
      technicianId: first._id.toString(),
      technician: { id: first._id.toString(), name: 'First Tech' },
      actor: { id: owner._id.toString(), name: 'Owner One' },
    });
    expect(response.body.data.items[1]).toMatchObject({
      action: 'REASSIGNED',
      previousTechnicianId: first._id.toString(),
      previousTechnician: { id: first._id.toString(), name: 'First Tech' },
      technicianId: second._id.toString(),
      technician: { id: second._id.toString(), name: 'Second Tech' },
    });
  });

  it('merges both history arrays into one chronological timeline', async () => {
    const { owner, organization } = await makeOwner();
    const { profile: technician } = await makeTechnician();
    const issue = await createIssue(organization, owner);
    const at = (minute) => new Date(`2026-01-01T10:${minute}:00.000Z`);

    await Issue.updateOne(
      { _id: issue.id },
      {
        $push: {
          assignmentHistory: {
            $each: [
              {
                previousTechnicianId: null,
                technicianId: technician._id,
                action: 'ASSIGNED',
                actorId: owner._id,
                at: at('01'),
              },
              {
                previousTechnicianId: technician._id,
                technicianId: null,
                action: 'REASSIGNED',
                actorId: owner._id,
                at: at('03'),
              },
            ],
          },
          statusHistory: {
            $each: [
              {
                fromStatus: 'OPEN',
                status: 'ACKNOWLEDGED',
                actorId: owner._id,
                reason: '',
                at: at('02'),
              },
              {
                fromStatus: 'ACKNOWLEDGED',
                status: 'IN_PROGRESS',
                actorId: owner._id,
                reason: '',
                at: at('04'),
              },
            ],
          },
        },
      },
    );

    const response = await listAs(owner, organization, issue.id);
    expect(response.status).toBe(200);
    expect(response.body.data.items.map((item) => item.type)).toEqual([
      'ASSIGNMENT_CHANGE',
      'STATUS_CHANGE',
      'ASSIGNMENT_CHANGE',
      'STATUS_CHANGE',
    ]);
    expect(response.body.data.items.map((item) => new Date(item.at).toISOString())).toEqual([
      at('01').toISOString(),
      at('02').toISOString(),
      at('03').toISOString(),
      at('04').toISOString(),
    ]);
  });

  it('paginates the combined history', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const entries = Array.from({ length: 5 }, (_, index) => ({
      fromStatus: 'OPEN',
      status: 'ACKNOWLEDGED',
      actorId: owner._id,
      reason: `entry-${index}`,
      at: new Date(Date.UTC(2026, 0, 1, 10, index)),
    }));
    await Issue.updateOne({ _id: issue.id }, { $push: { statusHistory: { $each: entries } } });

    const pageTwo = await listAs(owner, organization, issue.id, '?page=2&limit=2');
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.data).toMatchObject({ page: 2, limit: 2, total: 5, totalPages: 3 });
    expect(pageTwo.body.data.items.map((item) => item.reason)).toEqual(['entry-2', 'entry-3']);
  });

  it('returns an empty paginated timeline for an issue with no history', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const response = await listAs(owner, organization, issue.id);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });

  it('allows owners and admins to read activity for any organization issue', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN', 'Admin One');
    const reporter = await makeMember(organization, 'REPORTER', 'Reporter One');
    const issue = await createIssue(organization, reporter);
    await changeStatus(organization, owner, issue.id, 'ACKNOWLEDGED');

    expect((await listAs(owner, organization, issue.id)).status).toBe(200);
    const asAdmin = await listAs(admin, organization, issue.id);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.items[0].actor.name).toBe('Owner One');
  });

  it('limits reporters to activity on issues they reported', async () => {
    const { organization } = await makeOwner();
    const reporterA = await makeMember(organization, 'REPORTER', 'Reporter A');
    const reporterB = await makeMember(organization, 'REPORTER', 'Reporter B');
    const issueA = await createIssue(organization, reporterA);
    const issueB = await createIssue(organization, reporterB, { title: 'Other reporter issue' });

    expect((await listAs(reporterA, organization, issueA.id)).status).toBe(200);
    const forbidden = await listAs(reporterA, organization, issueB.id);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('grants technicians activity access only on assigned issues', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician, profile } = await makeTechnician('Assigned Tech');
    const { user: otherTechnician } = await makeTechnician('Other Tech');
    const noProfile = await makeMember(organization, 'REPORTER');
    const issue = await createIssue(organization, owner);
    const unrelated = await createIssue(organization, owner, { title: 'Unrelated issue' });

    expect((await listAsTechnician(technician, issue.id)).status).toBe(404);
    await assign(organization, owner, issue.id, profile);

    const list = await listAsTechnician(technician, issue.id);
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0]).toMatchObject({
      action: 'ASSIGNED',
      technician: { name: 'Assigned Tech' },
      actor: { name: 'Owner One' },
    });

    expect((await listAsTechnician(technician, unrelated.id)).status).toBe(404);
    expect((await listAsTechnician(otherTechnician, issue.id)).status).toBe(404);
    expect((await listAsTechnician(noProfile, issue.id)).status).toBe(403);
    expect((await listAs(technician, organization, issue.id)).status).toBe(403);
  });

  it('requires authentication on both activity routes', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);

    const orgRoute = await request(app)
      .get(`/api/organizations/${organization._id}/issues/${issue.id}/activities`)
      .set('Origin', TRUSTED_ORIGIN);
    const technicianRoute = await request(app)
      .get(`/api/technician/issues/${issue.id}/activities`)
      .set('Origin', TRUSTED_ORIGIN);
    expect(orgRoute.status).toBe(401);
    expect(technicianRoute.status).toBe(401);
  });

  it('blocks cross-organization activity access', async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner('Other Owner');
    const issue = await createIssue(organization, owner);
    await changeStatus(organization, owner, issue.id, 'ACKNOWLEDGED');

    const foreignList = await listAs(other.owner, other.organization, issue.id);
    expect(foreignList.status).toBe(404);
    expect(foreignList.body.data).toBeUndefined();
  });

  it('returns 404 for missing or deleted issues', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician } = await makeTechnician();
    const issue = await createIssue(organization, owner);
    const missingIssueId = new Types.ObjectId().toString();

    expect((await listAs(owner, organization, missingIssueId)).status).toBe(404);
    expect((await listAsTechnician(technician, missingIssueId)).status).toBe(404);

    await Issue.deleteOne({ _id: issue.id });
    expect((await listAs(owner, organization, issue.id)).status).toBe(404);
  });

  it('does not grant platform super admins automatic activity access', async () => {
    const { owner, organization } = await makeOwner();
    const superAdmin = await createUser({ name: 'Super Admin' });
    await PlatformAdmin.create({ userId: superAdmin._id, status: 'ACTIVE' });
    const issue = await createIssue(organization, owner);

    expect((await listAs(superAdmin, organization, issue.id)).status).toBe(403);
    expect((await listAsTechnician(superAdmin, issue.id)).status).toBe(403);
  });

  it('rejects invalid pagination parameters', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician } = await makeTechnician();
    const issue = await createIssue(organization, owner);

    expect((await listAs(owner, organization, issue.id, '?page=0')).status).toBe(400);
    expect((await listAs(owner, organization, issue.id, '?limit=101')).status).toBe(400);
    expect((await listAsTechnician(technician, issue.id, '?page=-1')).status).toBe(400);
  });

  it('reads existing history without creating duplicate activity records', async () => {
    const { owner, organization } = await makeOwner();
    const { profile } = await makeTechnician();
    const issue = await createIssue(organization, owner);
    await changeStatus(organization, owner, issue.id, 'ACKNOWLEDGED');
    await changeStatus(organization, owner, issue.id, 'IN_PROGRESS');
    await assign(organization, owner, issue.id, profile);

    const first = await listAs(owner, organization, issue.id);
    const second = await listAs(owner, organization, issue.id);
    expect(first.body.data.total).toBe(3);
    expect(second.body.data.total).toBe(3);
    expect(first.body.data.items.map((item) => item.id)).toEqual(
      second.body.data.items.map((item) => item.id),
    );

    const stored = await Issue.findById(issue.id);
    expect(stored.statusHistory).toHaveLength(2);
    expect(stored.assignmentHistory).toHaveLength(1);
  });
});

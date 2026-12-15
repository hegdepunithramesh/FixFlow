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

describe('Issue soft deletion and Recycle Bin', () => {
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

  function deleteIssue(user, organization, issueId) {
    return request(app)
      .post(`/api/organizations/${organization._id}/issues/${issueId}/delete`)
      .set(bearer(user, env));
  }

  function recycleBin(user, organization, query = '') {
    return request(app)
      .get(`/api/organizations/${organization._id}/recycle-bin${query}`)
      .set(bearer(user, env));
  }

  function orgDetail(user, organization, issueId) {
    return request(app)
      .get(`/api/organizations/${organization._id}/issues/${issueId}`)
      .set(bearer(user, env));
  }

  function orgList(user, organization, query = '') {
    return request(app)
      .get(`/api/organizations/${organization._id}/issues${query}`)
      .set(bearer(user, env));
  }

  function techDetail(user, issueId) {
    return request(app).get(`/api/technician/issues/${issueId}`).set(bearer(user, env));
  }

  function techList(user) {
    return request(app).get('/api/technician/issues').set(bearer(user, env));
  }

  function restoreIssue(user, organization, issueId) {
    return request(app)
      .post(`/api/organizations/${organization._id}/recycle-bin/${issueId}/restore`)
      .set(bearer(user, env));
  }

  function permanentDelete(user, organization, issueId) {
    return request(app)
      .delete(`/api/organizations/${organization._id}/recycle-bin/${issueId}`)
      .set(bearer(user, env));
  }

  it('lets OWNER and ADMIN soft-delete an issue and records actor and timestamp', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN', 'Admin One');
    const first = await createIssue(organization, owner);
    const second = await createIssue(organization, owner, { title: 'Second issue' });

    const byOwner = await deleteIssue(owner, organization, first.id);
    expect(byOwner.status).toBe(200);
    expect(byOwner.body.data.issue).toMatchObject({
      id: first.id,
      issueNumber: 1,
      deletedBy: owner._id.toString(),
    });
    expect(byOwner.body.data.issue.deletedAt).toBeTruthy();

    const byAdmin = await deleteIssue(admin, organization, second.id);
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.data.issue.deletedBy).toBe(admin._id.toString());

    const stored = await Issue.findById(first.id);
    expect(stored).not.toBeNull();
    expect(stored.deletedAt).toBeInstanceOf(Date);
    expect(String(stored.deletedBy)).toBe(owner._id.toString());
    expect(stored.statusHistory).toEqual([]);
    expect(stored.issueNumber).toBe(1);
  });

  it('denies deletion to REPORTER, TECHNICIAN and SUPER_ADMIN', async () => {
    const { owner, organization } = await makeOwner();
    const reporter = await makeMember(organization, 'REPORTER', 'Reporter One');
    const { user: technician, profile } = await makeTechnician();
    const superAdmin = await createUser({ name: 'Super Admin' });
    await PlatformAdmin.create({ userId: superAdmin._id, status: 'ACTIVE' });
    const issue = await createIssue(organization, owner);
    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: profile._id.toString() });

    expect((await deleteIssue(reporter, organization, issue.id)).status).toBe(403);
    expect((await deleteIssue(technician, organization, issue.id)).status).toBe(403);
    expect((await deleteIssue(superAdmin, organization, issue.id)).status).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/technician/issues/${issue.id}/delete`)
          .set(bearer(technician, env))
      ).status,
    ).toBe(404);
    expect((await recycleBin(reporter, organization)).status).toBe(403);
    expect((await recycleBin(technician, organization)).status).toBe(403);
    expect((await recycleBin(superAdmin, organization)).status).toBe(403);
    expect((await Issue.findById(issue.id)).deletedAt).toBeNull();
  });

  it('excludes deleted issues from normal listings and detail routes', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician, profile } = await makeTechnician();
    const first = await createIssue(organization, owner);
    const second = await createIssue(organization, owner, { title: 'Second issue' });
    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${first.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: profile._id.toString() });

    expect((await deleteIssue(owner, organization, first.id)).status).toBe(200);

    const list = await orgList(owner, organization);
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(1);
    expect(list.body.data.items.map((item) => item.id)).toEqual([second.id]);
    expect((await orgDetail(owner, organization, first.id)).status).toBe(404);

    const techIssues = await techList(technician);
    expect(techIssues.body.data.total).toBe(0);
    expect((await techDetail(technician, first.id)).status).toBe(404);

    const otherRoutes = await Promise.all([
      request(app)
        .patch(`/api/organizations/${organization._id}/issues/${first.id}`)
        .set(bearer(owner, env))
        .send({ priority: 'URGENT' }),
      request(app)
        .post(`/api/organizations/${organization._id}/issues/${first.id}/assign`)
        .set(bearer(owner, env))
        .send({ technicianId: profile._id.toString() }),
      request(app)
        .patch(`/api/organizations/${organization._id}/issues/${first.id}/status`)
        .set(bearer(owner, env))
        .send({ status: 'ACKNOWLEDGED' }),
    ]);
    otherRoutes.forEach((response) => expect(response.status).toBe(404));
  });

  it('lists deleted issues in the organization Recycle Bin with pagination', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN', 'Admin Two');
    const issues = [];
    for (let index = 0; index < 3; index += 1) {
      issues.push(await createIssue(organization, owner, { title: `Issue number ${index}` }));
    }
    await deleteIssue(owner, organization, issues[0].id);
    await deleteIssue(admin, organization, issues[1].id);

    const firstPage = await recycleBin(owner, organization, '?page=1&limit=1');
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(firstPage.body.data.items).toHaveLength(1);
    expect(firstPage.body.data.items[0]).toMatchObject({
      id: issues[1].id,
      issueNumber: 2,
      title: 'Issue number 1',
      deletedBy: admin._id.toString(),
      deletedByUser: { id: admin._id.toString(), name: 'Admin Two' },
    });
    expect(firstPage.body.data.items[0].deletedAt).toBeTruthy();

    const secondPage = await recycleBin(owner, organization, '?page=2&limit=1');
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data.items[0].id).toBe(issues[0].id);
    expect(secondPage.body.data.items[0].deletedByUser.name).toBe('Owner One');

    const empty = await recycleBin(owner, organization);
    expect(empty.body.data.total).toBe(2);
  });

  it('isolates deleted issues between organizations', async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner('Other Owner');
    const issue = await createIssue(organization, owner);
    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);

    const foreignBin = await recycleBin(other.owner, other.organization);
    expect(foreignBin.status).toBe(200);
    expect(foreignBin.body.data.items).toHaveLength(0);

    expect((await deleteIssue(other.owner, other.organization, issue.id)).status).toBe(404);
    expect((await orgDetail(other.owner, other.organization, issue.id)).status).toBe(404);
    expect((await orgList(other.owner, other.organization)).body.data.total).toBe(0);
  });

  it('prevents repeated deletion and handles missing issues and unauthenticated requests', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const missingId = new Types.ObjectId().toString();

    expect((await deleteIssue(owner, organization, missingId)).status).toBe(404);

    const unauthenticated = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/delete`)
      .set('Origin', TRUSTED_ORIGIN);
    expect(unauthenticated.status).toBe(401);
    expect(
      (
        await request(app)
          .get(`/api/organizations/${organization._id}/recycle-bin`)
          .set('Origin', TRUSTED_ORIGIN)
      ).status,
    ).toBe(401);

    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);
    const repeated = await deleteIssue(owner, organization, issue.id);
    expect(repeated.status).toBe(404);
    expect((await recycleBin(owner, organization)).body.data.total).toBe(1);
    expect(await Issue.countDocuments({ _id: issue.id })).toBe(1);
  });

  it('blocks comments and activity access on deleted issues', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician, profile } = await makeTechnician();
    const issue = await createIssue(organization, owner);
    await request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issue.id}/status`)
      .set(bearer(owner, env))
      .send({ status: 'ACKNOWLEDGED' });
    const comment = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/comments`)
      .set(bearer(owner, env))
      .send({ content: 'Working on it' });
    expect(comment.status).toBe(201);
    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: profile._id.toString() });

    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);

    for (const path of ['comments', 'activities']) {
      expect(
        (
          await request(app)
            .get(`/api/organizations/${organization._id}/issues/${issue.id}/${path}`)
            .set(bearer(owner, env))
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app)
            .post(`/api/organizations/${organization._id}/issues/${issue.id}/${path}`)
            .set(bearer(owner, env))
            .send({ content: 'Still working' })
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app)
            .get(`/api/technician/issues/${issue.id}/${path}`)
            .set(bearer(technician, env))
        ).status,
      ).toBe(404);
    }
    expect(await IssueComment.countDocuments({ issueId: issue.id })).toBe(1);
    const stored = await Issue.findById(issue.id);
    expect(stored.statusHistory).toHaveLength(1);
    expect(stored.assignmentHistory).toHaveLength(1);
  });

  it('validates recycle-bin pagination and preserves issue numbering', async () => {
    const { owner, organization } = await makeOwner();
    const first = await createIssue(organization, owner);
    expect((await deleteIssue(owner, organization, first.id)).status).toBe(200);

    expect((await recycleBin(owner, organization, '?page=0')).status).toBe(400);
    expect((await recycleBin(owner, organization, '?limit=101')).status).toBe(400);

    const next = await createIssue(organization, owner, { title: 'Next issue' });
    expect(next.issueNumber).toBe(2);
  });
  it('restores a soft-deleted issue to normal listings with history intact', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician, profile } = await makeTechnician();
    const issue = await createIssue(organization, owner);
    await request(app)
      .patch(`/api/organizations/${organization._id}/issues/${issue.id}/status`)
      .set(bearer(owner, env))
      .send({ status: 'ACKNOWLEDGED' });
    await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: profile._id.toString() });
    const comment = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/comments`)
      .set(bearer(owner, env))
      .send({ content: 'Working on it' });
    expect(comment.status).toBe(201);
    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);
    expect((await orgList(owner, organization)).body.data.total).toBe(0);

    const restored = await restoreIssue(owner, organization, issue.id);
    expect(restored.status).toBe(200);
    expect(restored.body.data.issue).toMatchObject({
      id: issue.id,
      issueNumber: issue.issueNumber,
      status: 'ACKNOWLEDGED',
    });
    expect(restored.body.data.issue).not.toHaveProperty('deletedAt');
    expect(restored.body.data.issue).not.toHaveProperty('deletedBy');

    const stored = await Issue.findById(issue.id);
    expect(stored.deletedAt).toBeNull();
    expect(stored.deletedBy).toBeNull();
    expect(stored.statusHistory).toHaveLength(1);
    expect(stored.assignmentHistory).toHaveLength(1);

    expect((await orgList(owner, organization)).body.data.total).toBe(1);
    expect((await orgDetail(owner, organization, issue.id)).status).toBe(200);
    expect((await recycleBin(owner, organization)).body.data.total).toBe(0);
    expect((await techList(technician)).body.data.total).toBe(1);
    expect(await IssueComment.countDocuments({ issueId: issue.id })).toBe(1);
    expect(
      (
        await request(app)
          .get(`/api/organizations/${organization._id}/issues/${issue.id}/comments`)
          .set(bearer(owner, env))
      ).status,
    ).toBe(200);
  });

  it('rejects restoring active, missing or other-organization issues', async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner('Other Owner');
    const issue = await createIssue(organization, owner);
    const missingId = new Types.ObjectId().toString();

    expect((await restoreIssue(owner, organization, issue.id)).status).toBe(404);

    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);
    expect((await restoreIssue(other.owner, other.organization, issue.id)).status).toBe(404);
    expect((await restoreIssue(owner, organization, missingId)).status).toBe(404);
    expect((await restoreIssue(owner, organization, 'not-an-id')).status).toBe(400);

    const unauthenticated = await request(app)
      .post(`/api/organizations/${organization._id}/recycle-bin/${issue.id}/restore`)
      .set('Origin', TRUSTED_ORIGIN);
    expect(unauthenticated.status).toBe(401);
    expect((await Issue.findById(issue.id)).deletedAt).not.toBeNull();
  });

  it('denies restore and permanent delete to REPORTER, TECHNICIAN and SUPER_ADMIN', async () => {
    const { owner, organization } = await makeOwner();
    const reporter = await makeMember(organization, 'REPORTER', 'Reporter One');
    const { user: technician } = await makeTechnician();
    const superAdmin = await createUser({ name: 'Super Admin' });
    await PlatformAdmin.create({ userId: superAdmin._id, status: 'ACTIVE' });
    const issue = await createIssue(organization, owner);
    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);

    for (const user of [reporter, technician, superAdmin]) {
      expect((await restoreIssue(user, organization, issue.id)).status).toBe(403);
      expect((await permanentDelete(user, organization, issue.id)).status).toBe(403);
    }
    expect((await Issue.findById(issue.id)).deletedAt).not.toBeNull();
    expect((await recycleBin(owner, organization)).body.data.total).toBe(1);
  });

  it('permanently deletes a soft-deleted issue and its comments', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const comment = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/comments`)
      .set(bearer(owner, env))
      .send({ content: 'To be removed with the issue' });
    expect(comment.status).toBe(201);
    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);

    const removed = await permanentDelete(owner, organization, issue.id);
    expect(removed.status).toBe(200);
    expect(removed.body.data.issue).toMatchObject({ id: issue.id, issueNumber: 1 });

    expect(await Issue.findById(issue.id)).toBeNull();
    expect(await IssueComment.countDocuments({ issueId: issue.id })).toBe(0);
    expect((await recycleBin(owner, organization)).body.data.total).toBe(0);
    expect((await restoreIssue(owner, organization, issue.id)).status).toBe(404);
    expect((await permanentDelete(owner, organization, issue.id)).status).toBe(404);
  });

  it("cannot permanently delete an active issue or another organization's issue", async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner('Other Owner');
    const issue = await createIssue(organization, owner);

    expect((await permanentDelete(owner, organization, issue.id)).status).toBe(404);
    expect(await Issue.findById(issue.id)).not.toBeNull();

    expect((await deleteIssue(owner, organization, issue.id)).status).toBe(200);
    expect((await permanentDelete(other.owner, other.organization, issue.id)).status).toBe(404);
    expect((await permanentDelete(owner, organization, 'not-an-id')).status).toBe(400);
    const stored = await Issue.findById(issue.id);
    expect(stored).not.toBeNull();
    expect(stored.deletedAt).not.toBeNull();
  });

  it('keeps allocating issue numbers after a permanent deletion', async () => {
    const { owner, organization } = await makeOwner();
    const first = await createIssue(organization, owner);
    expect((await deleteIssue(owner, organization, first.id)).status).toBe(200);
    expect((await permanentDelete(owner, organization, first.id)).status).toBe(200);

    const second = await createIssue(organization, owner, { title: 'Next issue' });
    expect(second.issueNumber).toBe(2);
  });
});

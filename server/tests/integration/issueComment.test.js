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

describe('Issue comments', () => {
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
      availability: 'AVAILABLE',
      verificationStatus: 'VERIFIED',
      ...overrides,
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

  async function assign(organization, owner, issue, profile) {
    const response = await request(app)
      .post(`/api/organizations/${organization._id}/issues/${issue.id}/assign`)
      .set(bearer(owner, env))
      .send({ technicianId: profile._id.toString() });
    expect(response.status).toBe(200);
  }

  function base(organization, issue) {
    return `/api/organizations/${organization._id}/issues/${issue.id}/comments`;
  }

  function techBase(issueId) {
    return `/api/technician/issues/${issueId}/comments`;
  }

  function post(user, path, content) {
    return request(app).post(path).set(bearer(user, env)).send({ content });
  }

  async function addComment(user, organization, issue, content) {
    const response = await post(user, base(organization, issue), content);
    expect(response.status).toBe(201);
    return response.body.data.comment;
  }

  it('adds a comment with identity and scope derived from the server context', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const response = await post(owner, base(organization, issue), '  Investigating now.  ');

    expect(response.status).toBe(201);
    expect(response.body.data.comment).toMatchObject({
      content: 'Investigating now.',
      authorId: owner._id.toString(),
      authorRole: 'OWNER',
      organizationId: organization._id.toString(),
      issueId: issue.id,
      editedAt: null,
      author: { id: owner._id.toString(), name: owner.name },
    });
    expect(await IssueComment.countDocuments({ issueId: issue.id })).toBe(1);
  });

  it('rejects client-supplied author, role and scope fields (no mass assignment)', async () => {
    const { owner, organization } = await makeOwner();
    const stranger = await createUser();
    const other = await makeOwner();
    const issue = await createIssue(organization, owner);

    const response = await request(app)
      .post(base(organization, issue))
      .set(bearer(owner, env))
      .send({
        content: 'Looks fine',
        authorId: stranger._id.toString(),
        authorRole: 'SUPER_ADMIN',
        organizationId: other.organization._id.toString(),
        issueId: new Types.ObjectId().toString(),
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await IssueComment.countDocuments({})).toBe(0);
  });

  it('lists comments chronologically with pagination metadata', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    await addComment(owner, organization, issue, 'First');
    await addComment(owner, organization, issue, 'Second');
    await addComment(owner, organization, issue, 'Third');

    const firstPage = await request(app)
      .get(`${base(organization, issue)}?page=1&limit=2`)
      .set(bearer(owner, env));
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(firstPage.body.data.items.map((item) => item.content)).toEqual(['First', 'Second']);

    const secondPage = await request(app)
      .get(`${base(organization, issue)}?page=2&limit=2`)
      .set(bearer(owner, env));
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.data.items.map((item) => item.content)).toEqual(['Third']);
  });

  it('returns an empty paginated list when there are no comments', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const response = await request(app).get(base(organization, issue)).set(bearer(owner, env));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });

  it('lets authors edit and delete their own comments and records editedAt', async () => {
    const { organization } = await makeOwner();
    const reporter = await makeMember(organization, 'REPORTER');
    const issue = await createIssue(organization, reporter);
    const comment = await addComment(reporter, organization, issue, 'Original text');

    const edited = await request(app)
      .patch(`${base(organization, issue)}/${comment.id}`)
      .set(bearer(reporter, env))
      .send({ content: 'Updated text' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.comment.content).toBe('Updated text');
    expect(edited.body.data.comment.editedAt).toBeTruthy();
    expect(edited.body.data.comment.authorId).toBe(reporter._id.toString());

    const removed = await request(app)
      .delete(`${base(organization, issue)}/${comment.id}`)
      .set(bearer(reporter, env));
    expect(removed.status).toBe(200);
    expect(removed.body.data.comment).toEqual({ id: comment.id });
    expect(await IssueComment.countDocuments({})).toBe(0);
  });

  it('prevents modifying or deleting other users’ comments', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN');
    const reporter = await makeMember(organization, 'REPORTER');
    const issue = await createIssue(organization, reporter);
    const comment = await addComment(reporter, organization, issue, 'Reporter comment');

    const edit = await request(app)
      .patch(`${base(organization, issue)}/${comment.id}`)
      .set(bearer(admin, env))
      .send({ content: 'Hijacked' });
    expect(edit.status).toBe(403);
    expect(edit.body.error.code).toBe('FORBIDDEN');

    const remove = await request(app)
      .delete(`${base(organization, issue)}/${comment.id}`)
      .set(bearer(owner, env));
    expect(remove.status).toBe(403);

    const stored = await IssueComment.findById(comment.id);
    expect(stored.content).toBe('Reporter comment');
    expect(stored.editedAt).toBeNull();
  });

  it('enforces reporter permissions on own and other reported issues', async () => {
    const { organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN');
    const reporterA = await makeMember(organization, 'REPORTER');
    const reporterB = await makeMember(organization, 'REPORTER');
    const issueA = await createIssue(organization, reporterA);
    const issueB = await createIssue(organization, reporterB, { title: 'Other reporter issue' });

    const ownList = await request(app).get(base(organization, issueA)).set(bearer(reporterA, env));
    expect(ownList.status).toBe(200);
    const ownPost = await post(reporterA, base(organization, issueA), 'My update');
    expect(ownPost.status).toBe(201);

    const otherList = await request(app)
      .get(base(organization, issueB))
      .set(bearer(reporterA, env));
    expect(otherList.status).toBe(403);
    const otherPost = await post(reporterA, base(organization, issueB), 'Not allowed');
    expect(otherPost.status).toBe(403);
    expect(await IssueComment.countDocuments({ issueId: issueB.id })).toBe(0);

    const foreignComment = await addComment(admin, organization, issueA, 'By an admin');
    const foreignEdit = await request(app)
      .patch(`${base(organization, issueA)}/${foreignComment.id}`)
      .set(bearer(reporterA, env))
      .send({ content: 'Changed' });
    expect(foreignEdit.status).toBe(403);
  });

  it('allows owners and admins to view and comment on every organization issue', async () => {
    const { owner, organization } = await makeOwner();
    const admin = await makeMember(organization, 'ADMIN');
    const reporter = await makeMember(organization, 'REPORTER');
    const issue = await createIssue(organization, reporter);

    expect((await request(app).get(base(organization, issue)).set(bearer(owner, env))).status).toBe(
      200,
    );
    const asAdmin = await post(admin, base(organization, issue), 'Admin is on it');
    expect(asAdmin.status).toBe(201);
    expect(asAdmin.body.data.comment.authorRole).toBe('ADMIN');

    const reporterComment = await addComment(reporter, organization, issue, 'Thanks');
    const ownerEdit = await request(app)
      .patch(`${base(organization, issue)}/${reporterComment.id}`)
      .set(bearer(owner, env))
      .send({ content: 'No' });
    expect(ownerEdit.status).toBe(403);
  });

  it('grants technicians comment access only on issues assigned to their profile', async () => {
    const { owner, organization } = await makeOwner();
    const { user: technician, profile } = await makeTechnician();
    const { user: otherTechnician } = await makeTechnician();
    const noProfile = await makeMember(organization, 'REPORTER');
    const issue = await createIssue(organization, owner);
    const unrelated = await createIssue(organization, owner, { title: 'Unrelated issue' });

    expect((await request(app).get(techBase(issue.id)).set(bearer(technician, env))).status).toBe(
      404,
    );
    await assign(organization, owner, issue, profile);

    const list = await request(app).get(techBase(issue.id)).set(bearer(technician, env));
    expect(list.status).toBe(200);
    const created = await post(technician, techBase(issue.id), 'Technician update');
    expect(created.status).toBe(201);
    expect(created.body.data.comment.authorRole).toBe('TECHNICIAN');
    expect(created.body.data.comment.organizationId).toBe(organization._id.toString());

    const edited = await request(app)
      .patch(`${techBase(issue.id)}/${created.body.data.comment.id}`)
      .set(bearer(technician, env))
      .send({ content: 'Technician update edited' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.comment.editedAt).toBeTruthy();

    const removed = await request(app)
      .delete(`${techBase(issue.id)}/${created.body.data.comment.id}`)
      .set(bearer(technician, env));
    expect(removed.status).toBe(200);

    expect(
      (await request(app).get(techBase(unrelated.id)).set(bearer(technician, env))).status,
    ).toBe(404);
    expect(
      (await request(app).get(techBase(issue.id)).set(bearer(otherTechnician, env))).status,
    ).toBe(404);
    expect((await request(app).get(techBase(issue.id)).set(bearer(noProfile, env))).status).toBe(
      403,
    );
    expect(
      (await request(app).get(base(organization, issue)).set(bearer(technician, env))).status,
    ).toBe(403);
  });

  it('blocks cross-organization and cross-issue comment access', async () => {
    const { owner, organization } = await makeOwner();
    const other = await makeOwner();
    const issue = await createIssue(organization, owner);
    const otherIssue = await createIssue(other.organization, other.owner);
    const comment = await addComment(owner, organization, issue, 'Private discussion');

    const foreignList = await request(app)
      .get(base(other.organization, issue))
      .set(bearer(other.owner, env));
    expect(foreignList.status).toBe(404);

    const foreignPost = await post(other.owner, base(other.organization, issue), 'Intruder');
    expect(foreignPost.status).toBe(404);

    const foreignCommentId = (
      await addComment(other.owner, other.organization, otherIssue, 'Other org comment')
    ).id;
    const foreignEdit = await request(app)
      .patch(`${base(organization, issue)}/${foreignCommentId}`)
      .set(bearer(owner, env))
      .send({ content: 'Cross-org edit' });
    expect(foreignEdit.status).toBe(404);

    const siblingIssue = await createIssue(organization, owner, { title: 'Sibling issue' });
    const siblingComment = await addComment(owner, organization, siblingIssue, 'Sibling comment');
    const crossIssueEdit = await request(app)
      .patch(`${base(organization, issue)}/${siblingComment.id}`)
      .set(bearer(owner, env))
      .send({ content: 'Cross-issue edit' });
    expect(crossIssueEdit.status).toBe(404);

    expect((await IssueComment.findById(foreignCommentId)).content).toBe('Other org comment');
    expect((await IssueComment.findById(siblingComment.id)).content).toBe('Sibling comment');
    expect((await IssueComment.findById(comment.id)).content).toBe('Private discussion');
  });

  it('rejects empty, whitespace-only, oversized and non-string content', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const path = base(organization, issue);

    for (const content of ['', '     ', 'x'.repeat(2001), 42]) {
      const response = await post(owner, path, content);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await IssueComment.countDocuments({})).toBe(0);

    const valid = await post(owner, path, 'x'.repeat(2000));
    expect(valid.status).toBe(201);
  });

  it('validates pagination and comment identifiers', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);

    expect(
      (
        await request(app)
          .get(`${base(organization, issue)}?page=0`)
          .set(bearer(owner, env))
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get(`${base(organization, issue)}?limit=101`)
          .set(bearer(owner, env))
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(`${base(organization, issue)}/not-an-id`)
          .set(bearer(owner, env))
          .send({ content: 'Hi' })
      ).status,
    ).toBe(400);
  });

  it('returns 404 for missing or deleted issues and missing comments', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const missingIssueId = new Types.ObjectId().toString();

    expect(
      (
        await request(app)
          .get(base(organization, { id: missingIssueId }))
          .set(bearer(owner, env))
      ).status,
    ).toBe(404);
    expect((await post(owner, base(organization, { id: missingIssueId }), 'Hello')).status).toBe(
      404,
    );

    const comment = await addComment(owner, organization, issue, 'To be removed');
    await Issue.deleteOne({ _id: issue.id });
    expect((await request(app).get(base(organization, issue)).set(bearer(owner, env))).status).toBe(
      404,
    );
    expect(
      (
        await request(app)
          .patch(`${base(organization, issue)}/${comment.id}`)
          .set(bearer(owner, env))
          .send({ content: 'After delete' })
      ).status,
    ).toBe(404);

    await Issue.create({
      _id: issue.id,
      organizationId: organization._id,
      issueNumber: issue.issueNumber,
      title: issue.title,
      description: issue.description,
      category: issue.category,
      reporterId: owner._id,
    });
    const missingCommentId = new Types.ObjectId().toString();
    expect(
      (
        await request(app)
          .delete(`${base(organization, issue)}/${missingCommentId}`)
          .set(bearer(owner, env))
      ).status,
    ).toBe(404);
    expect(await IssueComment.countDocuments({})).toBe(1);
  });

  it('requires authentication for every comment operation', async () => {
    const { owner, organization } = await makeOwner();
    const issue = await createIssue(organization, owner);
    const comment = await addComment(owner, organization, issue, 'Existing comment');
    const path = base(organization, issue);

    expect((await request(app).get(path).set('Origin', TRUSTED_ORIGIN)).status).toBe(401);
    expect(
      (await request(app).post(path).set('Origin', TRUSTED_ORIGIN).send({ content: 'Hi' })).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .patch(`${path}/${comment.id}`)
          .set('Origin', TRUSTED_ORIGIN)
          .send({ content: 'Hi' })
      ).status,
    ).toBe(401);
    expect(
      (await request(app).delete(`${path}/${comment.id}`).set('Origin', TRUSTED_ORIGIN)).status,
    ).toBe(401);
    expect((await request(app).get(techBase(issue.id)).set('Origin', TRUSTED_ORIGIN)).status).toBe(
      401,
    );
  });

  it('does not grant platform super admins automatic access to organization discussions', async () => {
    const { owner, organization } = await makeOwner();
    const superAdmin = await createUser();
    await PlatformAdmin.create({ userId: superAdmin._id, status: 'ACTIVE' });
    const issue = await createIssue(organization, owner);

    expect(
      (await request(app).get(base(organization, issue)).set(bearer(superAdmin, env))).status,
    ).toBe(403);
    expect((await post(superAdmin, base(organization, issue), 'Hello')).status).toBe(403);
    expect((await request(app).get(techBase(issue.id)).set(bearer(superAdmin, env))).status).toBe(
      403,
    );
  });
});

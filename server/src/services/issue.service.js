const Issue = require('../models/issue.model');
const TechnicianProfile = require('../models/technicianProfile.model');
const IssueComment = require('../models/issueComment.model');
const Organization = require('../models/organization.model');
const { AppError } = require('../utils/AppError');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');
const { withTransaction } = require('../utils/withTransaction');
const { ISSUE_TRANSITIONS } = require('../config/constants');

const MANAGERS = ['OWNER', 'ADMIN'];
const MEMBERS = ['OWNER', 'ADMIN', 'REPORTER'];
const MAX_NUMBER_ATTEMPTS = 5;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isIssueNumberConflict(error) {
  return Boolean(
    error?.code === 11000 && error?.keyPattern && Object.hasOwn(error.keyPattern, 'issueNumber'),
  );
}

function toIssueView(issue) {
  const reporter = issue.populated('reporterId') ? issue.reporterId : null;
  const technician = issue.populated('assignedTechnicianId') ? issue.assignedTechnicianId : null;
  const organization = issue.populated('organizationId') ? issue.organizationId : null;
  const rawTechnicianId = issue.assignedTechnicianId;

  return {
    id: issue._id.toString(),
    organizationId: (organization?._id ?? issue.organizationId).toString(),
    organization: organization
      ? { id: organization._id.toString(), name: organization.name }
      : null,
    issueNumber: issue.issueNumber,
    title: issue.title,
    description: issue.description,
    category: issue.category,
    priority: issue.priority,
    status: issue.status,
    reporterId: (reporter?._id ?? issue.reporterId).toString(),
    reporter: reporter
      ? { id: reporter._id.toString(), name: reporter.name, email: reporter.email }
      : null,
    assignedTechnicianId: technician
      ? technician._id.toString()
      : rawTechnicianId
        ? rawTechnicianId.toString()
        : null,
    assignedTechnician: technician
      ? {
          id: technician._id.toString(),
          verificationStatus: technician.verificationStatus,
          availability: technician.availability,
          name: technician.userId?.name ?? null,
        }
      : null,
    dueDate: issue.dueDate,
    location: issue.location,
    resolvedAt: issue.resolvedAt,
    closedAt: issue.closedAt,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  };
}

/** Compact view for the Recycle Bin; normal issue views never expose deletion metadata. */
function toDeletedIssueView(issue) {
  const deletedBy = issue.populated('deletedBy') ? issue.deletedBy : null;

  return {
    id: issue._id.toString(),
    organizationId: issue.organizationId.toString(),
    issueNumber: issue.issueNumber,
    title: issue.title,
    deletedAt: issue.deletedAt,
    deletedBy: (deletedBy?._id ?? issue.deletedBy)?.toString() ?? null,
    deletedByUser: deletedBy ? { id: deletedBy._id.toString(), name: deletedBy.name } : null,
  };
}

async function findOrganizationIssue(organizationId, issueId) {
  const issue = await Issue.findOne({ _id: issueId, organizationId, deletedAt: null });
  if (!issue) {
    throw new AppError(404, 'NOT_FOUND', 'Issue not found');
  }
  return issue;
}

async function createIssue(context, payload, actorId) {
  assertOrganizationRole(context, MEMBERS);
  const organizationId = context.organization._id;

  for (let attempt = 0; attempt < MAX_NUMBER_ATTEMPTS; attempt += 1) {
    try {
      return await withTransaction(async (session) => {
        const organization = await Organization.findOneAndUpdate(
          { _id: organizationId },
          { $inc: { issueCounter: 1 } },
          { new: true, session },
        ).select('issueCounter');
        const nextNumber = organization.issueCounter;
        const [issue] = await Issue.create(
          [
            {
              organizationId,
              issueNumber: nextNumber,
              title: payload.title.trim(),
              description: payload.description.trim(),
              category: payload.category,
              priority: payload.priority ?? 'MEDIUM',
              status: 'OPEN',
              reporterId: actorId,
              assignedTechnicianId: null,
              dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
              location: payload.location?.trim() ?? '',
            },
          ],
          { session },
        );
        return toIssueView(issue);
      });
    } catch (error) {
      if (isIssueNumberConflict(error) && attempt < MAX_NUMBER_ATTEMPTS - 1) continue;
      throw error;
    }
  }

  throw new AppError(409, 'CONFLICT', 'Could not allocate an issue number');
}

async function listIssues(
  context,
  actorId,
  { q, status, category, priority, assignedTechnicianId, unassigned, page = 1, limit = 20 } = {},
) {
  const filter = { organizationId: context.organization._id, deletedAt: null };
  if (context.role === 'REPORTER') filter.reporterId = actorId;
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (priority) filter.priority = priority;
  if (assignedTechnicianId) filter.assignedTechnicianId = assignedTechnicianId;
  if (unassigned === 'true') filter.assignedTechnicianId = null;
  else if (unassigned === 'false') filter.assignedTechnicianId = { $ne: null };

  if (q) {
    const term = q.replace(/^#/, '').trim();
    const number = Number(term);
    const conditions = [{ title: new RegExp(escapeRegex(term), 'i') }];
    if (Number.isInteger(number) && number > 0) conditions.push({ issueNumber: number });
    filter.$or = conditions;
  }

  const total = await Issue.countDocuments(filter);
  const issues = await Issue.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('reporterId', 'name email')
    .populate({
      path: 'assignedTechnicianId',
      select: 'userId verificationStatus availability',
      populate: { path: 'userId', select: 'name' },
    });

  return {
    items: issues.map(toIssueView),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function getIssue(context, issueId, actorId) {
  const issue = await findOrganizationIssue(context.organization._id, issueId);
  if (context.role === 'REPORTER' && String(issue.reporterId) !== String(actorId)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only view issues you reported');
  }
  await issue.populate('reporterId', 'name email');
  await issue.populate({
    path: 'assignedTechnicianId',
    select: 'userId verificationStatus availability',
    populate: { path: 'userId', select: 'name' },
  });
  return toIssueView(issue);
}

async function updateIssue(context, issueId, payload) {
  assertOrganizationRole(context, MANAGERS);
  const issue = await findOrganizationIssue(context.organization._id, issueId);

  if (payload.title !== undefined) issue.title = payload.title.trim();
  if (payload.description !== undefined) issue.description = payload.description.trim();
  if (payload.category !== undefined) issue.category = payload.category;
  if (payload.priority !== undefined) issue.priority = payload.priority;
  if (payload.dueDate !== undefined)
    issue.dueDate = payload.dueDate ? new Date(payload.dueDate) : null;
  if (payload.location !== undefined) issue.location = payload.location?.trim() ?? '';

  await issue.save();
  return toIssueView(issue);
}

async function assignTechnician(context, issueId, technicianId, actorId) {
  assertOrganizationRole(context, MANAGERS);
  const issue = await findOrganizationIssue(context.organization._id, issueId);

  const technician = await TechnicianProfile.findById(technicianId);
  if (
    !technician ||
    technician.verificationStatus !== 'VERIFIED' ||
    technician.availability !== 'AVAILABLE'
  ) {
    throw new AppError(
      409,
      'TECHNICIAN_NOT_ELIGIBLE',
      'Technician must have a VERIFIED profile and be AVAILABLE',
    );
  }

  const previous = issue.assignedTechnicianId ? issue.assignedTechnicianId.toString() : null;
  issue.assignedTechnicianId = technician._id;
  issue.assignmentHistory.push({
    previousTechnicianId: previous ? previous : null,
    technicianId: technician._id,
    action: previous ? 'REASSIGNED' : 'ASSIGNED',
    actorId,
    at: new Date(),
  });
  await issue.save();
  return toIssueView(issue);
}

async function changeStatus(context, issueId, status, actorId, reason = '') {
  assertOrganizationRole(context, MANAGERS);
  const issue = await findOrganizationIssue(context.organization._id, issueId);
  const from = issue.status;

  if (!ISSUE_TRANSITIONS[from]?.includes(status)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot change status from ${from} to ${status}`,
    );
  }

  const now = new Date();
  if (status === 'RESOLVED') issue.resolvedAt = now;
  if (status === 'CLOSED') issue.closedAt = now;
  if (from === 'RESOLVED' && status !== 'RESOLVED' && status !== 'CLOSED') {
    issue.resolvedAt = null;
  }
  if (from === 'CLOSED' && status !== 'CLOSED') {
    issue.closedAt = null;
    issue.resolvedAt = null;
  }

  issue.status = status;
  issue.statusHistory.push({ fromStatus: from, status, actorId, reason, at: now });
  await issue.save();
  return toIssueView(issue);
}

async function listAssignedIssues(profileId, { status, page = 1, limit = 20 } = {}) {
  const filter = { assignedTechnicianId: profileId, deletedAt: null };
  if (status) filter.status = status;

  const total = await Issue.countDocuments(filter);
  const issues = await Issue.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('organizationId', 'name slug');

  return {
    items: issues.map(toIssueView),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function getAssignedIssue(profileId, issueId) {
  const issue = await Issue.findOne({
    _id: issueId,
    assignedTechnicianId: profileId,
    deletedAt: null,
  }).populate('organizationId', 'name slug');
  if (!issue) {
    throw new AppError(404, 'NOT_FOUND', 'Assigned issue not found');
  }
  return toIssueView(issue);
}

/** Assigned technicians may only resolve their own IN_PROGRESS issues. */
async function changeAssignedIssueStatus(profileId, issueId, actorId) {
  const issue = await Issue.findOne({
    _id: issueId,
    assignedTechnicianId: profileId,
    deletedAt: null,
  });
  if (!issue) {
    throw new AppError(404, 'NOT_FOUND', 'Assigned issue not found');
  }
  if (issue.status !== 'IN_PROGRESS') {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      'Only an in-progress assigned issue can be marked resolved by its technician',
    );
  }

  const now = new Date();
  issue.status = 'RESOLVED';
  issue.resolvedAt = now;
  issue.statusHistory.push({
    fromStatus: 'IN_PROGRESS',
    status: 'RESOLVED',
    actorId,
    reason: '',
    at: now,
  });
  await issue.save();
  return toIssueView(issue);
}

/** OWNER/ADMIN only. findOrganizationIssue excludes already-deleted issues. */
async function softDeleteIssue(context, issueId, actorId) {
  assertOrganizationRole(context, MANAGERS);
  const issue = await findOrganizationIssue(context.organization._id, issueId);

  issue.deletedAt = new Date();
  issue.deletedBy = actorId;
  await issue.save();
  return toDeletedIssueView(issue);
}

/** OWNER/ADMIN only. Restores a soft-deleted issue to active state. */
async function restoreIssue(context, issueId, _actorId) {
  assertOrganizationRole(context, MANAGERS);
  const issue = await Issue.findOne({
    _id: issueId,
    organizationId: context.organization._id,
    deletedAt: { $ne: null },
  });
  if (!issue) {
    throw new AppError(404, 'NOT_FOUND', 'Deleted issue not found');
  }

  issue.deletedAt = null;
  issue.deletedBy = null;
  await issue.save();
  await issue.populate('reporterId', 'name email');
  await issue.populate({
    path: 'assignedTechnicianId',
    select: 'userId verificationStatus availability',
    populate: { path: 'userId', select: 'name' },
  });
  return toIssueView(issue);
}

/** OWNER/ADMIN only. Permanently deletes a soft-deleted issue and its comments. */
async function permanentlyDeleteIssue(context, issueId, _actorId) {
  assertOrganizationRole(context, MANAGERS);
  const organizationId = context.organization._id;

  return withTransaction(async (session) => {
    const issue = await Issue.findOne({
      _id: issueId,
      organizationId,
      deletedAt: { $ne: null },
    }).session(session);
    if (!issue) {
      throw new AppError(404, 'NOT_FOUND', 'Deleted issue not found');
    }

    await IssueComment.deleteMany({
      issueId: issue._id,
      organizationId: issue.organizationId,
    }).session(session);
    await issue.deleteOne({ session });
    return { id: issueId.toString(), issueNumber: issue.issueNumber, title: issue.title };
  });
}

async function listDeletedIssues(context, { page = 1, limit = 20 } = {}) {
  assertOrganizationRole(context, MANAGERS);
  const filter = { organizationId: context.organization._id, deletedAt: { $ne: null } };
  const total = await Issue.countDocuments(filter);
  const issues = await Issue.find(filter)
    .sort({ deletedAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('deletedBy', 'name');

  return {
    items: issues.map(toDeletedIssueView),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

module.exports = {
  createIssue,
  listIssues,
  getIssue,
  updateIssue,
  assignTechnician,
  changeStatus,
  listAssignedIssues,
  getAssignedIssue,
  changeAssignedIssueStatus,
  softDeleteIssue,
  listDeletedIssues,
  restoreIssue,
  permanentlyDeleteIssue,
};

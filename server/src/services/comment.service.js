const Issue = require('../models/issue.model');
const IssueComment = require('../models/issueComment.model');
const { AppError } = require('../utils/AppError');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');

const ORGANIZATION_COMMENT_ROLES = ['OWNER', 'ADMIN', 'REPORTER'];

/**
 * Resolve the issue and the author's display role from server-side context only.
 * Technicians are authorized by their assigned profile (no membership needed);
 * organization members are authorized by their active membership role.
 */
async function resolveIssueAccess(context, issueId, actorId) {
  const organizationContext = context?.organizationContext;
  const technicianProfile = context?.technicianProfile;

  if (technicianProfile) {
    const issue = await Issue.findOne({
      _id: issueId,
      assignedTechnicianId: technicianProfile._id,
      deletedAt: null,
    });
    if (!issue) {
      throw new AppError(404, 'NOT_FOUND', 'Assigned issue not found');
    }
    return { issue, authorRole: 'TECHNICIAN' };
  }

  if (organizationContext) {
    assertOrganizationRole(organizationContext, ORGANIZATION_COMMENT_ROLES);
    const issue = await Issue.findOne({
      _id: issueId,
      organizationId: organizationContext.organization._id,
      deletedAt: null,
    });
    if (!issue) {
      throw new AppError(404, 'NOT_FOUND', 'Issue not found');
    }
    if (organizationContext.role === 'REPORTER' && String(issue.reporterId) !== String(actorId)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only access issues you reported');
    }
    return { issue, authorRole: organizationContext.role };
  }

  throw new AppError(403, 'FORBIDDEN', 'Issue access required');
}

async function findIssueComment(issue, commentId) {
  const comment = await IssueComment.findOne({
    _id: commentId,
    issueId: issue._id,
    organizationId: issue.organizationId,
  });
  if (!comment) {
    throw new AppError(404, 'NOT_FOUND', 'Comment not found');
  }
  return comment;
}

function assertOwnership(comment, actorId, action) {
  if (String(comment.authorId) !== String(actorId)) {
    throw new AppError(403, 'FORBIDDEN', `You can only ${action} your own comments`);
  }
}

async function listComments(context, issueId, actorId, { page = 1, limit = 20 } = {}) {
  const { issue } = await resolveIssueAccess(context, issueId, actorId);
  const filter = { issueId: issue._id, organizationId: issue.organizationId };
  const total = await IssueComment.countDocuments(filter);
  const comments = await IssueComment.find(filter)
    .sort({ createdAt: 1, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('authorId', 'name');

  return {
    items: comments.map((comment) => comment.toPublic()),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

async function createComment(context, issueId, actorId, content) {
  const { issue, authorRole } = await resolveIssueAccess(context, issueId, actorId);
  const comment = await IssueComment.create({
    organizationId: issue.organizationId,
    issueId: issue._id,
    authorId: actorId,
    authorRole,
    content,
  });
  await comment.populate('authorId', 'name');
  return comment.toPublic();
}

async function updateComment(context, issueId, commentId, actorId, content) {
  const { issue } = await resolveIssueAccess(context, issueId, actorId);
  const comment = await findIssueComment(issue, commentId);
  assertOwnership(comment, actorId, 'edit');

  comment.content = content;
  comment.editedAt = new Date();
  await comment.save();
  await comment.populate('authorId', 'name');
  return comment.toPublic();
}

async function deleteComment(context, issueId, commentId, actorId) {
  const { issue } = await resolveIssueAccess(context, issueId, actorId);
  const comment = await findIssueComment(issue, commentId);
  assertOwnership(comment, actorId, 'delete');

  await comment.deleteOne();
  return { id: comment._id.toString() };
}

module.exports = { listComments, createComment, updateComment, deleteComment };

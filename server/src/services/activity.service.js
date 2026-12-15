const Issue = require('../models/issue.model');
const User = require('../models/user.model');
const TechnicianProfile = require('../models/technicianProfile.model');
const { AppError } = require('../utils/AppError');
const { assertOrganizationRole } = require('../utils/assertOrganizationRole');

const ORGANIZATION_ACTIVITY_ROLES = ['OWNER', 'ADMIN', 'REPORTER'];

/**
 * Reads are derived from the authenticated server context only. Technicians are
 * authorized by their assigned profile; organization members by their active
 * membership role. No client-supplied actor or role is ever accepted.
 */
async function resolveAccessibleIssue(context, issueId, actorId) {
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
    return issue;
  }

  if (organizationContext) {
    assertOrganizationRole(organizationContext, ORGANIZATION_ACTIVITY_ROLES);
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
    return issue;
  }

  throw new AppError(403, 'FORBIDDEN', 'Issue access required');
}

/** Project the two existing embedded arrays into one deterministic timeline. */
function collectEntries(issue) {
  const entries = [];

  (issue.statusHistory || []).forEach((change, index) => {
    entries.push({
      key: `status-${index}`,
      type: 'STATUS_CHANGE',
      at: change.at,
      actorId: change.actorId ? change.actorId.toString() : null,
      fromStatus: change.fromStatus ?? null,
      toStatus: change.status,
      reason: change.reason ?? '',
      action: null,
      previousTechnicianId: null,
      technicianId: null,
      order: index,
    });
  });

  (issue.assignmentHistory || []).forEach((change, index) => {
    entries.push({
      key: `assignment-${index}`,
      type: 'ASSIGNMENT_CHANGE',
      at: change.at,
      actorId: change.actorId ? change.actorId.toString() : null,
      fromStatus: null,
      toStatus: null,
      reason: '',
      action: change.action,
      previousTechnicianId: change.previousTechnicianId
        ? change.previousTechnicianId.toString()
        : null,
      technicianId: change.technicianId ? change.technicianId.toString() : null,
      order: index,
    });
  });

  entries.sort((a, b) => {
    const timeDifference = new Date(a.at).getTime() - new Date(b.at).getTime();
    if (timeDifference !== 0) return timeDifference;
    if (a.type !== b.type) return a.type === 'STATUS_CHANGE' ? -1 : 1;
    return a.order - b.order;
  });

  return entries;
}

function uniqueIds(entries, field) {
  return [
    ...new Set(
      entries
        .map((entry) => entry[field])
        .filter(Boolean)
        .map(String),
    ),
  ];
}

async function loadDisplayData(entries) {
  const actorIds = uniqueIds(entries, 'actorId');
  const technicianIds = [
    ...new Set([
      ...uniqueIds(entries, 'previousTechnicianId'),
      ...uniqueIds(entries, 'technicianId'),
    ]),
  ];

  const [actors, profiles] = await Promise.all([
    actorIds.length ? User.find({ _id: { $in: actorIds } }).select('name') : [],
    technicianIds.length
      ? TechnicianProfile.find({ _id: { $in: technicianIds } })
          .select('userId')
          .populate('userId', 'name')
      : [],
  ]);

  return {
    actors: new Map(actors.map((actor) => [actor._id.toString(), actor.name])),
    technicians: new Map(
      profiles.map((profile) => [profile._id.toString(), profile.userId?.name ?? null]),
    ),
  };
}

function personView(id, names) {
  if (!id) return null;
  return { id, name: names.get(id) ?? null };
}

function toActivityView(entry, display) {
  return {
    id: entry.key,
    type: entry.type,
    at: entry.at,
    actorId: entry.actorId,
    actor: personView(entry.actorId, display.actors),
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    reason: entry.reason,
    action: entry.action,
    previousTechnicianId: entry.previousTechnicianId,
    previousTechnician: personView(entry.previousTechnicianId, display.technicians),
    technicianId: entry.technicianId,
    technician: personView(entry.technicianId, display.technicians),
  };
}

async function listActivities(context, issueId, actorId, { page = 1, limit = 20 } = {}) {
  const issue = await resolveAccessibleIssue(context, issueId, actorId);
  const entries = collectEntries(issue);
  const total = entries.length;
  const pageEntries = entries.slice((page - 1) * limit, page * limit);
  const display = await loadDisplayData(pageEntries);

  return {
    items: pageEntries.map((entry) => toActivityView(entry, display)),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

module.exports = { listActivities };

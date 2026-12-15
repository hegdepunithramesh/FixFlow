import { api } from '../config/api';

export const MAX_COMMENT_LENGTH = 2000;
const DEFAULT_PAGE_SIZE = 20;

function commentsPath(scope, organizationId, issueId) {
  return scope === 'technician'
    ? `/api/technician/issues/${issueId}/comments`
    : `/api/organizations/${organizationId}/issues/${issueId}/comments`;
}

async function listComments(path, { page = 1, limit = DEFAULT_PAGE_SIZE } = {}) {
  const response = await api.get(path, { params: { page, limit } });
  return response.data.data;
}

async function createComment(path, content) {
  const response = await api.post(path, { content });
  return response.data.data.comment;
}

async function updateComment(path, commentId, content) {
  const response = await api.patch(`${path}/${commentId}`, { content });
  return response.data.data.comment;
}

async function deleteComment(path, commentId) {
  const response = await api.delete(`${path}/${commentId}`);
  return response.data.data.comment;
}

/** Organization members (OWNER/ADMIN/REPORTER) use the membership-scoped routes. */
export async function list(organizationId, issueId, query) {
  return listComments(commentsPath('organization', organizationId, issueId), query);
}

export async function create(organizationId, issueId, content) {
  return createComment(commentsPath('organization', organizationId, issueId), content);
}

export async function update(organizationId, issueId, commentId, content) {
  return updateComment(commentsPath('organization', organizationId, issueId), commentId, content);
}

export async function remove(organizationId, issueId, commentId) {
  return deleteComment(commentsPath('organization', organizationId, issueId), commentId);
}

/** Technicians use the assignment-scoped routes; no organization membership is needed. */
export async function listAssigned(issueId, query) {
  return listComments(commentsPath('technician', null, issueId), query);
}

export async function createAssigned(issueId, content) {
  return createComment(commentsPath('technician', null, issueId), content);
}

export async function updateAssigned(issueId, commentId, content) {
  return updateComment(commentsPath('technician', null, issueId), commentId, content);
}

export async function removeAssigned(issueId, commentId) {
  return deleteComment(commentsPath('technician', null, issueId), commentId);
}

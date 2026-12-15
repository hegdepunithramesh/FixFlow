import { api } from '../config/api';

const DEFAULT_PAGE_SIZE = 20;

async function listActivities(path, { page = 1, limit = DEFAULT_PAGE_SIZE } = {}) {
  const response = await api.get(path, { params: { page, limit } });
  return response.data.data;
}

/** Organization members (OWNER/ADMIN/REPORTER) use the membership-scoped route. */
export async function list(organizationId, issueId, query) {
  return listActivities(`/api/organizations/${organizationId}/issues/${issueId}/activities`, query);
}

/** Technicians use the assignment-scoped route; no organization membership is needed. */
export async function listAssigned(issueId, query) {
  return listActivities(`/api/technician/issues/${issueId}/activities`, query);
}

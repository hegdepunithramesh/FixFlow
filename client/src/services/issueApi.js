import { api } from '../config/api';

export async function list(
  organizationId,
  { page = 1, limit = 20, status, category, priority } = {},
) {
  const response = await api.get(`/api/organizations/${organizationId}/issues`, {
    params: { page, limit, status, category, priority },
  });
  return response.data.data;
}

export async function create(organizationId, payload) {
  const response = await api.post(`/api/organizations/${organizationId}/issues`, payload);
  return response.data.data.issue;
}

export async function get(organizationId, issueId) {
  const response = await api.get(`/api/organizations/${organizationId}/issues/${issueId}`);
  return response.data.data.issue;
}

export async function update(organizationId, issueId, payload) {
  const response = await api.patch(
    `/api/organizations/${organizationId}/issues/${issueId}`,
    payload,
  );
  return response.data.data.issue;
}

/** OWNER/ADMIN only; technicianId is a global TechnicianProfile id. */
export async function assign(organizationId, issueId, technicianId) {
  const response = await api.post(`/api/organizations/${organizationId}/issues/${issueId}/assign`, {
    technicianId,
  });
  return response.data.data.issue;
}

export async function changeStatus(organizationId, issueId, status, reason = '') {
  const response = await api.patch(
    `/api/organizations/${organizationId}/issues/${issueId}/status`,
    {
      status,
      reason,
    },
  );
  return response.data.data.issue;
}

/** OWNER/ADMIN only. Soft-deletes the issue; the document and its history are kept. */
export async function softDelete(organizationId, issueId) {
  const response = await api.post(`/api/organizations/${organizationId}/issues/${issueId}/delete`);
  return response.data.data.issue;
}

/** OWNER/ADMIN only. Paginated list of soft-deleted issues in this organization. */
export async function listDeleted(organizationId, { page = 1, limit = 20 } = {}) {
  const response = await api.get(`/api/organizations/${organizationId}/recycle-bin`, {
    params: { page, limit },
  });
  return response.data.data;
}

/** OWNER/ADMIN only. Restores a soft-deleted issue; it reappears in normal lists. */
export async function restore(organizationId, issueId) {
  const response = await api.post(
    `/api/organizations/${organizationId}/recycle-bin/${issueId}/restore`,
  );
  return response.data.data.issue;
}

/** OWNER/ADMIN only. Permanently deletes a soft-deleted issue and its comments. */
export async function permanentDelete(organizationId, issueId) {
  const response = await api.delete(`/api/organizations/${organizationId}/recycle-bin/${issueId}`);
  return response.data.data.issue;
}

/** Technician access is limited to assigned issues by the backend. */
export async function listAssigned({ page = 1, limit = 20, status } = {}) {
  const response = await api.get('/api/technician/issues', {
    params: { page, limit, status },
  });
  return response.data.data;
}

export async function getAssigned(issueId) {
  const response = await api.get(`/api/technician/issues/${issueId}`);
  return response.data.data.issue;
}

/** Assigned technicians may only mark an in-progress issue RESOLVED. */
export async function changeAssignedStatus(issueId, status) {
  const response = await api.patch(`/api/technician/issues/${issueId}/status`, { status });
  return response.data.data.issue;
}

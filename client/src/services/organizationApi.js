import { api } from '../config/api';

export async function list({ page = 1, limit = 20 } = {}) {
  const response = await api.get('/api/organizations', { params: { page, limit } });
  return response.data.data;
}

/** Public discovery: only ACTIVE + PUBLIC organizations are returned by the backend. */
export async function discover({ q, type, city, state, page = 1, limit = 20 } = {}) {
  const response = await api.get('/api/organizations/discover', {
    params: { page, limit, q, type, city, state },
  });
  return response.data.data;
}

export async function get(organizationId) {
  const response = await api.get(`/api/organizations/${organizationId}`);
  return response.data.data.organization;
}

export async function create(payload) {
  const response = await api.post('/api/organizations', payload);
  return response.data.data;
}

export async function join(organizationId, { joinCode } = {}) {
  const response = await api.post(`/api/organizations/${organizationId}/join`, { joinCode });
  return response.data.data;
}

export async function update(organizationId, payload) {
  const response = await api.patch(`/api/organizations/${organizationId}`, payload);
  return response.data.data.organization;
}

export async function updateJoiningSettings(organizationId, payload) {
  const response = await api.patch(`/api/organizations/${organizationId}/joining`, payload);
  return response.data.data;
}

export async function rotateJoinCode(organizationId) {
  const response = await api.post(`/api/organizations/${organizationId}/join-code/rotate`);
  return response.data.data;
}

export async function listAuditLogs(organizationId, { page = 1, limit = 20 } = {}) {
  const response = await api.get(`/api/organizations/${organizationId}/audit-logs`, {
    params: { page, limit },
  });
  return response.data.data;
}

export async function archive(organizationId) {
  const response = await api.post(`/api/organizations/${organizationId}/archive`);
  return response.data.data.organization;
}

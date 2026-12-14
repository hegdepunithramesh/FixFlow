import { api } from '../config/api';

export async function create(organizationId, { reason } = {}) {
  const response = await api.post(`/api/organizations/${organizationId}/admin-requests`, {
    reason,
  });
  return response.data.data;
}

export async function listForOrganization(organizationId, { status, page = 1, limit = 20 } = {}) {
  const response = await api.get(`/api/organizations/${organizationId}/admin-requests`, {
    params: { status, page, limit },
  });
  return response.data.data;
}

export async function listMine({ page = 1, limit = 20 } = {}) {
  const response = await api.get('/api/admin-requests/me', { params: { page, limit } });
  return response.data.data;
}

export async function approve(organizationId, requestId, { reviewNote } = {}) {
  const response = await api.post(
    `/api/organizations/${organizationId}/admin-requests/${requestId}/approve`,
    { reviewNote },
  );
  return response.data.data;
}

export async function reject(organizationId, requestId, { reviewNote } = {}) {
  const response = await api.post(
    `/api/organizations/${organizationId}/admin-requests/${requestId}/reject`,
    { reviewNote },
  );
  return response.data.data;
}

export async function cancel(requestId) {
  const response = await api.post(`/api/admin-requests/${requestId}/cancel`);
  return response.data.data;
}

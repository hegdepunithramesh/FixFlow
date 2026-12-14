import { api } from '../config/api';

export async function create(organizationId, { email, role }) {
  const response = await api.post(`/api/organizations/${organizationId}/invitations`, {
    email,
    role,
  });
  return response.data.data;
}

export async function list(organizationId, { page = 1, limit = 20 } = {}) {
  const response = await api.get(`/api/organizations/${organizationId}/invitations`, {
    params: { page, limit },
  });
  return response.data.data;
}

export async function revoke(organizationId, invitationId) {
  const response = await api.delete(
    `/api/organizations/${organizationId}/invitations/${invitationId}`,
  );
  return response.data.data;
}

export async function accept(token) {
  const response = await api.post('/api/invitations/accept', { token });
  return response.data.data;
}

export async function reject(token) {
  const response = await api.post('/api/invitations/reject', { token });
  return response.data.data;
}

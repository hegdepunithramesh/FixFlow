import { api } from '../config/api';

export async function list(organizationId, { page = 1, limit = 20 } = {}) {
  const response = await api.get(`/api/organizations/${organizationId}/members`, {
    params: { page, limit },
  });
  return response.data.data;
}

export async function changeRole(organizationId, userId, role) {
  const response = await api.patch(`/api/organizations/${organizationId}/members/${userId}`, {
    role,
  });
  return response.data.data.membership;
}

export async function remove(organizationId, userId) {
  const response = await api.delete(`/api/organizations/${organizationId}/members/${userId}`);
  return response.data.data.membership;
}

export async function transferOwnership(organizationId, newOwnerUserId) {
  const response = await api.post(`/api/organizations/${organizationId}/ownership-transfer`, {
    newOwnerUserId,
  });
  return response.data.data;
}

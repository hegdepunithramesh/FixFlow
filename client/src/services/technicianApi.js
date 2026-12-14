import { api } from '../config/api';

export async function getMyProfile() {
  const response = await api.get('/api/technicians/profile/me');
  return response.data.data.profile;
}

export async function createProfile(payload) {
  const response = await api.post('/api/technicians/profile', payload);
  return response.data.data.profile;
}

export async function updateProfile(payload) {
  const response = await api.patch('/api/technicians/profile/me', payload);
  return response.data.data.profile;
}

export async function requestReverification() {
  const response = await api.post('/api/technicians/profile/me/reverification');
  return response.data.data.profile;
}

/** Directory results are already filtered to VERIFIED + AVAILABLE by the backend. */
export async function directory({
  q,
  specialization,
  serviceArea,
  city,
  state,
  page = 1,
  limit = 20,
} = {}) {
  const response = await api.get('/api/technicians', {
    params: { q, specialization, serviceArea, city, state, page, limit },
  });
  return response.data.data;
}

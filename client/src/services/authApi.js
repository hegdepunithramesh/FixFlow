import { api } from '../config/api';
import { setAccessToken, clearAccessToken } from '../auth/tokenStore';
import { refreshAccessToken } from '../auth/refresh';

/** Registration never authenticates: the response contains only user + onboarding. */
export async function register(payload) {
  const response = await api.post('/api/auth/register', payload, { skipAuthRefresh: true });
  return response.data.data;
}

export async function login({ email, password }) {
  const response = await api.post(
    '/api/auth/login',
    { email, password },
    { skipAuthRefresh: true },
  );
  setAccessToken(response.data.data.accessToken);
  return response.data.data;
}

export async function logout() {
  try {
    await api.post('/api/auth/logout', {}, { skipAuthRefresh: true });
  } finally {
    clearAccessToken();
  }
}

export async function logoutAll() {
  try {
    await api.post('/api/auth/logout-all', {}, { skipAuthRefresh: true });
  } finally {
    clearAccessToken();
  }
}

/** Returns { user, capabilities } derived by the backend from MongoDB. */
export async function fetchMe() {
  const response = await api.get('/api/auth/me');
  return response.data.data;
}

export async function restoreSession() {
  await refreshAccessToken();
  return fetchMe();
}

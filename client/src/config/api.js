import axios from 'axios';
import { API_URL } from './env';
import { getAccessToken, clearAccessToken } from '../auth/tokenStore';
import { refreshAccessToken } from '../auth/refresh';
import { normalizeApiError } from '../utils/apiError';

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && !config.skipAuth) {
    config.headers = config.headers || {};
    if (typeof config.headers.set === 'function') {
      config.headers.set('Authorization', `Bearer ${token}`);
    } else {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {};
    const status = error.response?.status;

    if (status === 401 && !config.skipAuthRefresh && !config._retry) {
      config._retry = true;
      try {
        await refreshAccessToken();
        return api(config);
      } catch {
        clearAccessToken();
        return Promise.reject(normalizeApiError(error));
      }
    }

    return Promise.reject(normalizeApiError(error));
  },
);

export default api;

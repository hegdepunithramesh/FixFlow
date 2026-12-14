import axios from 'axios';
import { API_URL } from '../config/env';
import { setAccessToken, clearAccessToken } from './tokenStore';

let refreshPromise = null;

export function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await axios.post(
        `${API_URL}/api/auth/refresh`,
        {},
        { withCredentials: true },
      );
      const token = response.data?.data?.accessToken;
      if (!token) throw new Error('Refresh response did not include an access token');
      setAccessToken(token);
      return token;
    } catch (error) {
      clearAccessToken();
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAccessToken, subscribe } from '../auth/tokenStore';
import * as authApi from '../services/authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [capabilities, setCapabilities] = useState(null);
  const [tokenPresent, setTokenPresent] = useState(() => Boolean(getAccessToken()));
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  useEffect(() => subscribe(() => setTokenPresent(Boolean(getAccessToken()))), []);

  const restore = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const restored = await authApi.restoreSession();
      setUser(restored.user);
      setCapabilities(restored.capabilities ?? null);
      setStatus('authenticated');
    } catch {
      setUser(null);
      setCapabilities(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  const login = useCallback(async (credentials) => {
    setError(null);
    try {
      const result = await authApi.login(credentials);
      setUser(result.user);
      // Login does not return capabilities; read them from /api/auth/me.
      let nextCapabilities = result.capabilities ?? null;
      if (!nextCapabilities) {
        try {
          const me = await authApi.fetchMe();
          nextCapabilities = me?.capabilities ?? null;
        } catch {
          nextCapabilities = null;
        }
      }
      setCapabilities(nextCapabilities);
      setStatus('authenticated');
      return result;
    } catch (apiError) {
      setError(apiError);
      throw apiError;
    }
  }, []);

  /** Registration does not authenticate the user. */
  const register = useCallback(async (details) => {
    setError(null);
    try {
      return await authApi.register(details);
    } catch (apiError) {
      setError(apiError);
      throw apiError;
    }
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setCapabilities(null);
    setStatus('unauthenticated');
  }, []);

  const logoutAll = useCallback(async () => {
    await authApi.logoutAll();
    setUser(null);
    setCapabilities(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo(
    () => ({
      user,
      capabilities,
      status,
      error,
      isAuthenticated: status === 'authenticated' && tokenPresent,
      login,
      register,
      logout,
      logoutAll,
      refresh: restore,
    }),
    [user, capabilities, status, error, tokenPresent, login, register, logout, logoutAll, restore],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { authApi } from '../api/index.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Set when a session that used to exist is gone, so login/dashboard can tell
  // the visitor why they were signed out instead of silently redirecting.
  const [sessionNote, setSessionNote] = useState('');
  // One in-flight /auth/me at a time (StrictMode mounts effects twice in dev).
  const meRequestRef = useRef(null);
  // Bumped on every explicit auth change so a late session check cannot
  // resurrect a user who has just logged out.
  const sessionRef = useRef(0);
  // True once this tab has held a real session; used to distinguish "never
  // signed in" from "signed out because the session expired".
  const hadSessionRef = useRef(false);

  const refreshUser = useCallback(async () => {
    if (meRequestRef.current) return meRequestRef.current;

    const session = sessionRef.current;
    setLoading(true);

    const request = authApi
      .me()
      .then((response) => {
        if (sessionRef.current !== session) return null;
        hadSessionRef.current = true;
        setUser(response.data.user);
        return response.data.user;
      })
      .catch((error) => {
        if (error.status !== 401) {
          console.error('Session restore failed', error);
        }
        if (sessionRef.current === session) {
          setUser(null);
          if (error.status === 401 && hadSessionRef.current) {
            setSessionNote('Your session expired. Please log in again.');
          }
          hadSessionRef.current = false;
        }
        return null;
      })
      .finally(() => {
        meRequestRef.current = null;
        if (sessionRef.current === session) setLoading(false);
      });

    meRequestRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email, password) => {
    const response = await authApi.login({ email, password });
    sessionRef.current += 1;
    hadSessionRef.current = true;
    setSessionNote('');
    setUser(response.data.user);
    setLoading(false);
    return response.data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await authApi.register(payload);
    sessionRef.current += 1;
    hadSessionRef.current = true;
    setSessionNote('');
    setUser(response.data.user);
    setLoading(false);
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    sessionRef.current += 1;
    meRequestRef.current = null;
    setLoading(false);
    hadSessionRef.current = false;
    setSessionNote('');
    try {
      await authApi.logout();
    } finally {
      // Always drop local state, even if the request failed, so the UI never
      // shows a logged-in shell after the user asked to leave.
      setUser(null);
    }
  }, []);

  /**
   * Ends every server-side session for this account. The current refresh token
   * is revoked along with the rest, so this browser is signed out too.
   */
  const logoutAll = useCallback(async () => {
    sessionRef.current += 1;
    meRequestRef.current = null;
    setLoading(false);
    hadSessionRef.current = false;
    setSessionNote('');
    try {
      await authApi.logoutAll();
    } finally {
      setUser(null);
    }
  }, []);

  const updateUser = useCallback(async (payload) => {
    const response = await authApi.updateMe(payload);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const clearSessionNote = useCallback(() => setSessionNote(''), []);

  const value = useMemo(
    () => ({
      user,
      loading,
      sessionNote,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      updateUser,
      clearSessionNote,
    }),
    [
      user,
      loading,
      sessionNote,
      login,
      register,
      logout,
      logoutAll,
      refreshUser,
      updateUser,
      clearSessionNote,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}

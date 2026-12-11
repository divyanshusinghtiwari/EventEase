import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { registerUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { User } from '../types/api';

const TOKEN_STORAGE_KEY = 'eventease_token';
const USER_STORAGE_KEY = 'eventease_user';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredSession(): { token: string | null; user: User | null } {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    if (!token || !rawUser) {
      return { token: null, user: null };
    }
    const parsedUser = JSON.parse(rawUser) as User;
    return { token, user: parsedUser };
  } catch {
    return { token: null, user: null };
  }
}

function persistSession(token: string, user: User): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = readStoredSession();
  const [token, setToken] = useState<string | null>(initial.token);
  const [user, setUser] = useState<User | null>(initial.user);

  const navigate = useNavigate();
  const location = useLocation();
  const tokenRef = useRef<string | null>(token);
  const locationPathRef = useRef<string>(location.pathname);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    locationPathRef.current = location.pathname;
  }, [location.pathname]);

  const handleUnauthorized = useCallback(() => {
    if (!tokenRef.current) {
      return;
    }
    tokenRef.current = null;
    clearStoredSession();
    setToken(null);
    setUser(null);

    if (locationPathRef.current !== '/login') {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    registerUnauthorizedHandler(handleUnauthorized);
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [handleUnauthorized]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const result = await authApi.login({ email, password });
    persistSession(result.token, result.user);
    tokenRef.current = result.token;
    setToken(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string): Promise<User> => {
      const result = await authApi.register({ name, email, password });
      persistSession(result.token, result.user);
      tokenRef.current = result.token;
      setToken(result.token);
      setUser(result.user);
      return result.user;
    },
    [],
  );

  const logout = useCallback(() => {
    tokenRef.current = null;
    clearStoredSession();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
    }),
    [user, token, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

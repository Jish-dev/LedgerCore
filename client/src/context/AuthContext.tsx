import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { ErpContextData, UserInfo } from '../types';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: UserInfo | null;
  erpContext: ErpContextData | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  can: (permission: string) => boolean;
  refreshContext: () => Promise<void>;
  setUserProfile: (user: UserInfo) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hydratePreferences } = useTheme();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [erpContext, setErpContext] = useState<ErpContextData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSession = async () => {
    const token = localStorage.getItem('erp_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const [meRes, ctxRes] = await Promise.all([api.get('/auth/me'), api.get('/erp/context')]);
      const loadedUser: UserInfo = meRes.data.data;
      setUser(loadedUser);
      if (loadedUser.preferences) hydratePreferences(loadedUser.preferences);
      setErpContext(ctxRes.data.data);
    } catch {
      localStorage.removeItem('erp_token');
      setUser(null);
      setErpContext(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('erp_token', res.data.data.token);
    const loggedInUser: UserInfo = res.data.data.user;
    setUser(loggedInUser);
    if (loggedInUser.preferences) hydratePreferences(loggedInUser.preferences);
    const ctxRes = await api.get('/erp/context');
    setErpContext(ctxRes.data.data);
  };

  const logout = () => {
    localStorage.removeItem('erp_token');
    setUser(null);
    setErpContext(null);
  };

  const can = (permission: string) => {
    if (!user) return false;
    return user.permissions.includes(permission);
  };

  const refreshContext = async () => {
    const ctxRes = await api.get('/erp/context');
    setErpContext(ctxRes.data.data);
  };

  const setUserProfile = (updated: UserInfo) => {
    setUser(updated);
    if (updated.preferences) hydratePreferences(updated.preferences);
  };

  return (
    <AuthContext.Provider
      value={{ user, erpContext, loading, login, logout, can, refreshContext, setUserProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

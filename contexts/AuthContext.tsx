'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import api from '@/lib/api';

interface User { sub: string; username: string; role: string; token: string; }
interface AuthContextType { user: User | null; loading: boolean; login: (u: string, p: string) => Promise<void>; logout: () => void; }

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem('whm_user');
    if (stored) { try { setUser(JSON.parse(stored)); } catch {} }
    setLoading(false);
  }, []);

  const login = async (username: string, password: string) => {
    const res = await api.post('/whm/login', { username, password });
    const { token, role } = res.data.data;
    const userData: User = { sub: '', username, role, token };
    localStorage.setItem('whm_token', token);
    localStorage.setItem('whm_user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('whm_token');
    localStorage.removeItem('whm_user');
    setUser(null);
    window.location.href = '/login';
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

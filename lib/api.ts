import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('wshm_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      const url = err.config?.url || '';
      const hasToken = !!localStorage.getItem('wshm_token');

      // Only auto-redirect when a previously-authenticated request expires.
      // Do NOT redirect when the login endpoint itself returns 401
      // (wrong credentials) — let the catch block show the error toast instead.
      const onLoginPage = window.location.pathname === '/login';
      if (hasToken && !url.includes('/login') && !onLoginPage) {
        localStorage.removeItem('wshm_token');
        localStorage.removeItem('wshm_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;

export const getErrorMessage = (err: unknown): string => {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.error?.message || err.message || 'Something went wrong';
  }
  return 'An unexpected error occurred';
};

export const getSSEUrl = (path: string): string => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('wshm_token') : '';
  return `/api${path}${path.includes('?') ? '&' : '?'}token=${token}`;
};

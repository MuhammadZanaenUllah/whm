const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:2087';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('wshm_token');
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('wshm_token', token);
}

export function removeToken() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('wshm_token');
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.error?.message || json.error?.code || 'API Request Failed');
  }

  return json;
}

export function getStreamUrl(path: string): string {
  const token = getToken();
  return `${API_BASE}${path}${path.includes('?') ? '&' : '?'}token=${token}`;
}

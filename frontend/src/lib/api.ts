const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function getToken(): string | null {
  return localStorage.getItem('krikbuzz_token');
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem('krikbuzz_token', token);
  else localStorage.removeItem('krikbuzz_token');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface AuthUser {
  username: string;
}

// Held strictly in JS memory per secure session guidelines (never stored in localStorage)
let authToken: string | null = null;

export function clearAuthToken(): void {
  authToken = null;
}

export function getAuthHeaders(): Record<string, string> | null {
  if (!authToken) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };
}

export async function registerUser(username: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Registration failed.');
  }
  authToken = data.token;
  return data.user;
}

export async function loginUser(username: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Login failed.');
  }
  authToken = data.token;
  return data.user;
}

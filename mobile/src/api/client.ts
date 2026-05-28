import Constants from 'expo-constants';

const BASE: string =
  (Constants.expoConfig?.extra as any)?.apiBaseUrl || 'http://localhost:4000';

let authToken: string | null = null;
export function setAuthToken(t: string | null) {
  authToken = t;
}

async function request(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return { data };
}

export const api = {
  get: (p: string) => request('GET', p),
  post: (p: string, b?: unknown) => request('POST', p, b),
  put: (p: string, b?: unknown) => request('PUT', p, b),
  delete: (p: string) => request('DELETE', p),
};

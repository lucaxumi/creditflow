export type Account = { id: string; email: string; role: string; active: boolean };
export type Session = { accessToken: string; user: Account };

const api = '/api/v1/auth';
const csrf = () => /(?:^|;\s*)cf_csrf=([^;]+)/.exec(document.cookie)?.[1];

export class AuthError extends Error {
  constructor(readonly status: number) {
    super('Auth request failed');
  }
}

async function post(path: string, init: RequestInit = {}) {
  const response = await fetch(api + path, {
    method: 'POST',
    credentials: 'same-origin',
    ...init,
  });
  if (!response.ok) throw new AuthError(response.status);
  return response;
}

const json = (body: unknown): RequestInit => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export async function login(email: string, password: string): Promise<Session> {
  return (await post('/login', json({ email, password }))).json() as Promise<Session>;
}

export async function register(email: string, password: string): Promise<Session> {
  await post('/register', json({ email, password }));
  return login(email, password);
}

export async function forgotPassword(email: string): Promise<void> {
  await post('/password/forgot', json({ email }));
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await post('/password/reset', json({ token, password }));
}

export async function logout(): Promise<void> {
  await post('/logout', { headers: { 'X-CSRF-Token': csrf() ?? '' } });
}

let restoring: Promise<Session | null> | null = null;

// The API revokes the whole session if a refresh token is used twice, so calls
// are shared within this tab and serialized across tabs.
export function restore(): Promise<Session | null> {
  if (!csrf()) return Promise.resolve(null);
  const run = async () => {
    const token = csrf();
    if (!token) return null;
    const response = await post('/refresh', { headers: { 'X-CSRF-Token': token } });
    return (await response.json()) as Session;
  };
  restoring ??= (navigator.locks ? navigator.locks.request('cf-refresh', run) : run()).finally(
    () => {
      restoring = null;
    },
  ) as Promise<Session | null>;
  return restoring;
}

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

// Run solely against the disposable Compose environment. Never log tokens or passwords.
const base = process.env.SMOKE_URL ?? 'http://127.0.0.1:8080';
const origin = new URL(base).origin;
const api = base + '/api/v1';
const password = randomBytes(24).toString('hex');
const suffix = randomBytes(8).toString('hex');
const client = { email: `client-${suffix}@example.test`, password };
const staff = { email: `staff-${suffix}@example.test`, password, role: 'ANALYST' };
const admin = { email: process.env.BOOTSTRAP_EMAIL, password: process.env.BOOTSTRAP_PASSWORD };
assert.ok(admin.email && admin.password, 'Provide ephemeral bootstrap credentials');

async function call(path, status, { method = 'GET', body, access, cookies, source = origin } = {}) {
  const headers = { Origin: source };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (access) headers.Authorization = 'Bearer ' + access;
  if (cookies) {
    headers.Cookie = cookies.header;
    headers['X-CSRF-Token'] = cookies.csrf;
  }
  const response = await fetch(api + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, status, `${method} ${path}: HTTP status`);
  const data = status === 204 ? null : await response.json();
  if (data) assert.ok(!Object.hasOwn(data, 'password_hash'), 'No password hash in API output');
  return { data, response };
}
function session(result) {
  const setCookies = result.response.headers.getSetCookie();
  const refresh = setCookies.find((c) => c.startsWith('cf_refresh='));
  const csrf = setCookies.find((c) => c.startsWith('cf_csrf='));
  assert.ok(refresh?.includes('HttpOnly') && refresh.includes('SameSite=Strict') && csrf);
  assert.ok(!Object.hasOwn(result.data, 'refreshToken'));
  return {
    access: result.data.accessToken,
    cookies: {
      header: refresh.split(';')[0] + '; ' + csrf.split(';')[0],
      csrf: csrf.split(';')[0].slice(8),
    },
  };
}
const post = (path, status, body) => call(path, status, { method: 'POST', body });
const login = async (credentials) => session(await post('/auth/login', 200, credentials));

await post('/auth/register', 400, { ...client, role: 'ADMIN' });
const registration = await post('/auth/register', 201, client);
assert.equal(registration.data.role, 'CLIENT');
await post('/auth/register', 409, client);
await post('/auth/login', 401, { ...client, password: 'wrong-demo-password' });
const first = await login(client);
await call('/auth/me', 200, first);
await call('/admin/accounts', 403, first);
await call('/auth/refresh', 403, {
  method: 'POST',
  cookies: first.cookies,
  source: 'https://untrusted.example',
});
const rotated = session(
  await call('/auth/refresh', 200, { method: 'POST', cookies: first.cookies }),
);
await call('/auth/me', 200, rotated);
await call('/auth/refresh', 401, { method: 'POST', cookies: first.cookies });
await call('/auth/me', 401, rotated);
const concurrent = await login(client);
const pair = await Promise.all(
  [1, 2].map(() =>
    fetch(api + '/auth/refresh', {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: concurrent.cookies.header,
        'X-CSRF-Token': concurrent.cookies.csrf,
      },
      signal: AbortSignal.timeout(15000),
    }),
  ),
);
assert.deepEqual(pair.map((r) => r.status).sort(), [200, 401]);
const winner = pair.find((r) => r.status === 200);
assert.ok(winner);
const winnerData = await winner.json();
await call('/auth/me', 401, { access: winnerData.accessToken });

const again = await login(client);
await call('/auth/logout', 204, { method: 'POST', cookies: again.cookies });
await call('/auth/me', 401, again);
const a = await login(admin);
const created = await call('/admin/accounts', 201, {
  method: 'POST',
  access: a.access,
  body: staff,
});
const staffId = created.data.id;
assert.equal(created.data.role, 'ANALYST');
const staffLogin = await login({ email: staff.email, password: staff.password });
await call('/admin/accounts/' + staffId, 200, {
  method: 'PATCH',
  access: a.access,
  body: { active: false },
});
await call('/auth/me', 401, staffLogin);
await post('/auth/login', 401, { email: staff.email, password: staff.password });
await call('/auth/refresh', 401, { method: 'POST', cookies: staffLogin.cookies });
await call('/admin/accounts/' + staffId, 200, {
  method: 'PATCH',
  access: a.access,
  body: { active: true, role: 'ADVISOR' },
});
const staff2 = await login({ email: staff.email, password: staff.password });
const profile = await call('/auth/me', 200, staff2);
assert.equal(profile.data.role, 'ADVISOR');
await call('/admin/accounts', 200, a);
await call('/admin/accounts/' + staffId, 400, {
  method: 'PATCH',
  access: a.access,
  body: { role: 'ADMIN' },
});
// 1 previous failure for this staff identity: four more and then throttle.
for (let i = 0; i < 4; i++)
  await post('/auth/login', 401, { email: staff.email, password: 'wrong-demo-password' });
await post('/auth/login', 429, { email: staff.email, password: staff.password });
console.log(
  'PASS: registration, duplicate, login, RBAC, CSRF, token rotation/reuse, logout, account maintenance, deactivation and rate limit.',
);

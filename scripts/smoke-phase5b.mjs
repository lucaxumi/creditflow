import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

// Disposable Compose fixture only. Do not run against data you need to preserve.
const base = process.env.SMOKE_URL ?? 'http://127.0.0.1:8080';
const origin = new URL(base).origin;
const suffix = randomBytes(6).toString('hex').toUpperCase();
const password = randomBytes(24).toString('hex');
const cred = (prefix) => ({ email: `${prefix}-${suffix.toLowerCase()}@example.test`, password });
const profile = (n) => ({
  fictionalIdentifier: `DEMO-${suffix}-${n}`,
  displayName: `Persona ficticia ${n}`,
  category: 'RURAL',
});

async function call(path, expected, access, method = 'GET', body) {
  const headers = { Origin: origin };
  if (access) headers.Authorization = 'Bearer ' + access;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + '/api/v1' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(response.status, expected, `${method} ${path}: HTTP status`);
  return await response.json();
}
const login = async (c) => (await call('/auth/login', 200, undefined, 'POST', c)).accessToken;
const makeClient = async (c) => {
  await call('/auth/register', 201, undefined, 'POST', c);
  return login(c);
};
const admin = await login({
  email: process.env.BOOTSTRAP_EMAIL,
  password: process.env.BOOTSTRAP_PASSWORD,
});
const first = await makeClient(cred('customer-one')),
  second = await makeClient(cred('customer-two'));
const one = await call('/customers/me', 201, first, 'POST', profile(1));
await call('/customers/me', 409, first, 'POST', profile(4));
await call('/customers/me', 409, second, 'POST', profile(1));
const two = await call('/customers/me', 201, second, 'POST', profile(2));
assert.equal((await call('/customers/me', 200, first)).id, one.id);
await call('/customers/' + two.id, 404, first);
await call('/customers/' + one.id, 403, admin);
await call('/customers/me', 400, first, 'PATCH', { userId: two.id });
assert.equal(
  (await call('/customers/me', 200, first, 'PATCH', { category: 'COMMERCIAL' })).category,
  'COMMERCIAL',
);

const advisor1Cred = cred('advisor-one'),
  advisor2Cred = cred('advisor-two'),
  auditorCred = cred('auditor');
const a1 = await call('/admin/accounts', 201, admin, 'POST', { ...advisor1Cred, role: 'ADVISOR' });
const a2 = await call('/admin/accounts', 201, admin, 'POST', { ...advisor2Cred, role: 'ADVISOR' });
await call('/admin/accounts', 201, admin, 'POST', { ...auditorCred, role: 'AUDITOR' });
const advisor1 = await login(advisor1Cred),
  advisor2 = await login(advisor2Cred),
  auditor = await login(auditorCred);
await call('/customers/' + one.id, 404, advisor1);
await call('/admin/customer-assignments/' + one.id, 403, advisor1, 'POST', { advisorId: a1.id });
const directory = await call('/admin/customer-assignments', 200, admin);
const entry = directory.items.find((x) => x.id === one.id);
assert.ok(entry);
assert.deepEqual(Object.keys(entry).sort(), ['advisorId', 'fictionalIdentifier', 'id']);
assert.equal(entry.advisorId, null);
const initial = await call('/admin/customer-assignments/' + one.id, 201, admin, 'POST', {
  advisorId: a1.id,
});
assert.equal(
  (await call('/admin/customer-assignments/' + one.id, 201, admin, 'POST', { advisorId: a1.id }))
    .id,
  initial.id,
);
assert.equal((await call('/customers/' + one.id, 200, advisor1)).id, one.id);
await call('/customers/' + two.id, 404, advisor1);
assert.equal(
  (await call('/customers/' + one.id, 200, advisor1, 'PATCH', { category: 'RURAL' })).category,
  'RURAL',
);
const next = await call('/admin/customer-assignments/' + one.id, 201, admin, 'POST', {
  advisorId: a2.id,
});
assert.notEqual(next.id, initial.id);
await call('/customers/' + one.id, 404, advisor1);
await call('/customers/' + one.id, 404, advisor1, 'PATCH', { category: 'URBAN' });
assert.equal((await call('/customers/' + one.id, 200, advisor2)).id, one.id);
assert.ok((await call('/customers', 200, advisor2)).items.some((x) => x.id === one.id));
const provisioned = await call('/admin/customer-assignments/provision', 201, admin, 'POST', {
  ...profile(3),
  advisorId: a2.id,
});
assert.equal((await call('/customers/' + provisioned.id, 200, advisor2)).id, provisioned.id);
await call('/admin/accounts/' + a1.id, 200, admin, 'PATCH', { active: false });
await call('/admin/customer-assignments/' + one.id, 422, admin, 'POST', { advisorId: a1.id });

const terms = {
  minAmount: '500000',
  maxAmount: '20000000',
  minTermMonths: 6,
  maxTermMonths: 36,
  annualEffectiveRate: '0.18',
  requirements: [{ code: 'DEMO-PROOF', label: 'Soporte ficticio', required: true }],
};
const product = { ...terms, code: 'DEMO-' + suffix, name: 'Crédito ficticio fase 5B' };
await call('/catalog/products', 403, first, 'POST', product);
await call('/catalog/products', 403, auditor);
await call('/catalog/products', 422, admin, 'POST', { ...product, minAmount: '30000000' });
await call('/catalog/products', 422, admin, 'POST', {
  ...product,
  requirements: [terms.requirements[0], terms.requirements[0]],
});
const v1 = await call('/catalog/products', 201, admin, 'POST', product);
assert.equal(v1.version, 1);
assert.equal(v1.annualEffectiveRate, '0.18');
await call('/catalog/products', 409, admin, 'POST', product);
const quote = { productVersionId: v1.id, amount: '1000000', termMonths: 12 };
const sim = await call('/catalog/simulate', 200, first, 'POST', quote);
assert.equal(sim.regularPayment, '91046');
assert.equal(sim.lastPayment, '91050');
assert.equal(sim.totalInterest, '92556');
assert.equal(sim.totalPaid, '1092556');
assert.equal(sim.schedule.length, 12);
assert.equal(sim.schedule.at(-1).closingBalance, '0');
assert.equal(
  sim.schedule.reduce((total, r) => total + BigInt(r.principal), 0n).toString(),
  quote.amount,
);
await call('/catalog/simulate', 422, first, 'POST', { ...quote, amount: '499999' });
await call('/catalog/simulate', 422, first, 'POST', { ...quote, termMonths: 37 });
await call('/catalog/simulate', 400, first, 'POST', { ...quote, annualEffectiveRate: '0' });
const zero = await call('/catalog/products/' + v1.productId + '/versions', 201, admin, 'POST', {
  ...terms,
  annualEffectiveRate: '0',
  requirements: [{ code: 'DEMO-NEW', label: 'Otro soporte ficticio', required: true }],
});
assert.equal(zero.version, 2);
const old = await call('/catalog/versions/' + v1.id, 200, first);
assert.equal(old.annualEffectiveRate, '0.18');
assert.equal(old.requirements[0].code, 'DEMO-PROOF');
await call('/catalog/simulate', 409, first, 'POST', quote);
const z = await call('/catalog/simulate', 200, first, 'POST', {
  ...quote,
  productVersionId: zero.id,
});
assert.equal(z.totalInterest, '0');
assert.equal(z.totalPaid, '1000000');
const published = await Promise.all([
  call('/catalog/products/' + v1.productId + '/versions', 201, admin, 'POST', {
    ...terms,
    annualEffectiveRate: '0.20',
  }),
  call('/catalog/products/' + v1.productId + '/versions', 201, admin, 'POST', {
    ...terms,
    annualEffectiveRate: '0.22',
  }),
]);
assert.deepEqual(published.map((v) => v.version).sort(), [3, 4]);
const history = await call('/catalog/products/' + v1.productId + '/versions', 200, first);
assert.deepEqual(
  history.items.map((v) => v.version),
  [4, 3, 2, 1],
);
const current = (await call('/catalog/products', 200, first)).items.find(
  (v) => v.productId === v1.productId,
);
assert.equal(current.version, 4);
console.log(
  'PASS: synthetic customer ownership, assignment/reassignment, role enforcement, current catalog, immutable history, publication race and exact amortization.',
);

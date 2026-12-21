import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

// Only run against a disposable local environment; all participants and bytes are fictional.
const base = process.env.SMOKE_URL ?? 'http://127.0.0.1:8080';
const origin = new URL(base).origin;
const suffix = randomBytes(6).toString('hex');
const password = randomBytes(24).toString('hex');
const credentials = (name) => ({ email: name + '-' + suffix + '@example.test', password });
async function call(path, expected, access, method = 'GET', data) {
  const headers = { Origin: origin };
  if (access) headers.Authorization = 'Bearer ' + access;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + '/api/v1' + path, {
    method,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  });
  if (Array.isArray(expected)) {
    assert.ok(expected.includes(r.status), method + ' ' + path + ': ' + r.status);
    return { status: r.status, body: await r.json() };
  }
  assert.equal(r.status, expected, method + ' ' + path);
  return r.json();
}
const login = async (c) => (await call('/auth/login', 200, undefined, 'POST', c)).accessToken;
const admin = await login({
  email: process.env.BOOTSTRAP_EMAIL,
  password: process.env.BOOTSTRAP_PASSWORD,
});
const c = credentials('review-client');
await call('/auth/register', 201, undefined, 'POST', c);
const client = await login(c);
const customer = await call('/customers/me', 201, client, 'POST', {
  fictionalIdentifier: 'DEMO-REVIEW-' + suffix.toUpperCase(),
  displayName: 'Synthetic review customer',
  category: 'RURAL',
});
async function staff(label, role) {
  const cred = credentials(label);
  const account = await call('/admin/accounts', 201, admin, 'POST', { ...cred, role });
  return { id: account.id, access: await login(cred), cred };
}
const supervisor = await staff('review-supervisor', 'SUPERVISOR');
const first = await staff('review-analyst-first', 'ANALYST');
const second = await staff('review-analyst-second', 'ANALYST');
const inactive = await staff('review-analyst-inactive', 'ANALYST');
await call('/admin/accounts/' + inactive.id, 200, admin, 'PATCH', { active: false });
const directory = await call('/reviews/analysts', 200, supervisor.access);
assert.ok(directory.items.some((a) => a.id === first.id));
assert.ok(!directory.items.some((a) => a.id === inactive.id));
await call('/reviews/analysts', 403, first.access);
const product = (await call('/catalog/products', 200, client)).items.find(
  (p) => p.code === 'DEMO-COP',
);
assert.ok(product);
const finance = {
  monthlyIncome: '2000000',
  essentialExpenses: '1000000',
  existingInstallments: '300000',
};
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
async function upload(appPath, requirement, version, bytes = pdf) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), 'synthetic.pdf');
  const r = await fetch(
    base + '/api/v1' + appPath + '/requirements/' + requirement + '/document?version=' + version,
    {
      method: 'POST',
      headers: { Origin: origin, Authorization: 'Bearer ' + client },
      body: form,
      signal: AbortSignal.timeout(20000),
    },
  );
  assert.equal(r.status, 201);
  return r.json();
}
async function draft(income = finance.monthlyIncome) {
  const a = await call('/applications', 201, client, 'POST', {
    customerId: customer.id,
    productVersionId: product.id,
    amount: '1000000',
    termMonths: 12,
    requestKey: randomUUID(),
  });
  const appPath = '/applications/' + a.id,
    reviewPath = '/reviews/' + a.id;
  await call(appPath + '/finance', 200, client, 'PUT', {
    ...finance,
    monthlyIncome: income,
    version: 0,
  });
  const req = (await call(appPath + '/documents', 200, client)).items[0].requirementId;
  const doc = (await upload(appPath, req, 1)).document;
  const s = await call(appPath + '/submit', 200, client, 'POST', {
    version: 2,
    requestKey: randomUUID(),
  });
  assert.equal(s.version, 3);
  return { a, appPath, reviewPath, req, doc };
}
const { a, appPath, reviewPath, req, doc } = await draft();
const assign = { version: 3, analystId: first.id, requestKey: randomUUID() };
await call(reviewPath, 403, client);
await call(reviewPath, 404, first.access);
await call(reviewPath + '/assign', 403, first.access, 'POST', assign);
await call(reviewPath + '/assign', 422, supervisor.access, 'POST', {
  ...assign,
  analystId: supervisor.id,
});
await call(reviewPath + '/assign', 422, supervisor.access, 'POST', {
  ...assign,
  analystId: inactive.id,
});
const assigned = await call(reviewPath + '/assign', 200, supervisor.access, 'POST', assign);
assert.equal(assigned.status, 'EN_REVISION');
assert.equal(assigned.version, 4);
assert.deepEqual(
  await call(reviewPath + '/assign', 200, supervisor.access, 'POST', assign),
  assigned,
);
await call(reviewPath + '/assign', 409, supervisor.access, 'POST', { ...assign, version: 4 });
assert.ok(
  (await call('/reviews?status=EN_REVISION', 200, first.access)).items.some((x) => x.id === a.id),
);
assert.ok(!(await call('/reviews', 200, second.access)).items.some((x) => x.id === a.id));
const detail = await call(reviewPath, 200, first.access);
assert.equal(detail.revisionNo, 1);
assert.equal(detail.checklist[0].status, 'PENDING');
assert.equal(
  Date.parse(detail.assignment.dueAt) - Date.parse(detail.assignment.assignedAt),
  48 * 3600000,
);
assert.equal(detail.indicators.newInstallment, '91046');
assert.equal(detail.indicators.availableAfter, '608954');
assert.equal(detail.indicators.debtRatioPct, '19.5523000000');
assert.equal(detail.recommendation, null);
assert.ok(!Object.hasOwn(detail.checklist[0], 'objectKey'));
async function download(access, version, expected) {
  const r = await fetch(
    base +
      '/api/v1' +
      appPath +
      '/documents/' +
      doc.documentId +
      '/versions/' +
      version +
      '/content',
    {
      headers: { Origin: origin, Authorization: 'Bearer ' + access },
      signal: AbortSignal.timeout(20000),
    },
  );
  assert.equal(r.status, expected);
  if (expected === 200) {
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.ok((await r.arrayBuffer()).byteLength > 0);
  } else await r.text();
}
await download(second.access, 1, 404);
await download(first.access, 1, 200);
const validatePath = reviewPath + '/documents/' + doc.documentId + '/validate';
await call(validatePath, 403, supervisor.access, 'POST', {
  version: 4,
  documentVersionNo: 1,
  status: 'VALID',
});
await call(validatePath, 404, second.access, 'POST', {
  version: 4,
  documentVersionNo: 1,
  status: 'VALID',
});
await call(validatePath, 409, first.access, 'POST', {
  version: 4,
  documentVersionNo: 2,
  status: 'VALID',
});
await call(validatePath, 200, first.access, 'POST', {
  version: 4,
  documentVersionNo: 1,
  status: 'OBSERVED',
  reason: 'Synthetic missing detail',
});
await call(reviewPath + '/recommend', 422, first.access, 'POST', {
  version: 5,
  requestKey: randomUUID(),
  recommendation: 'APPROVE',
  reason: 'Demo',
});
await call(validatePath, 200, first.access, 'POST', {
  version: 5,
  documentVersionNo: 1,
  status: 'PENDING',
});
const reassigned = await call(reviewPath + '/reassign', 200, supervisor.access, 'POST', {
  version: 6,
  analystId: second.id,
  requestKey: randomUUID(),
});
assert.equal(reassigned.version, 7);
await call(reviewPath, 404, first.access);
await download(first.access, 1, 404);
assert.equal((await call(reviewPath, 200, second.access)).checklist[0].latest, null);
const correction = {
  version: 7,
  reason: 'Synthetic clarification required',
  requestKey: randomUUID(),
};
const corrected = await call(reviewPath + '/correction', 200, second.access, 'POST', correction);
assert.equal(corrected.status, 'CORRECCION');
assert.deepEqual(
  await call(reviewPath + '/correction', 200, second.access, 'POST', correction),
  corrected,
);
await call(reviewPath, 404, second.access);
const next = await call(appPath, 200, client);
assert.equal(next.revisionNo, 2);
assert.equal(next.submittedAt, null);
assert.deepEqual(next.finance, finance);
assert.equal((await call(appPath + '/documents', 200, client)).items[0].current.versionNo, 1);
const updated = await upload(
  appPath,
  req,
  8,
  Buffer.from('%PDF-1.4\n% synthetic correction\n%%EOF\n'),
);
assert.equal(updated.document.versionNo, 2);
await call(appPath + '/submit', 200, client, 'POST', { version: 9, requestKey: randomUUID() });
await call(reviewPath + '/assign', 200, supervisor.access, 'POST', {
  version: 10,
  analystId: first.id,
  requestKey: randomUUID(),
});
await download(first.access, 1, 404);
await download(first.access, 2, 200);
assert.equal((await call(reviewPath, 200, first.access)).checklist[0].status, 'PENDING');
await call(validatePath, 200, first.access, 'POST', {
  version: 11,
  documentVersionNo: 2,
  status: 'VALID',
});
const recommend = {
  version: 12,
  recommendation: 'APPROVE',
  reason: 'Synthetic human recommendation, not a decision',
  requestKey: randomUUID(),
};
const ready = await call(reviewPath + '/recommend', 200, first.access, 'POST', recommend);
assert.equal(ready.status, 'LISTA_DECISION');
assert.equal(ready.version, 13);
assert.deepEqual(
  await call(reviewPath + '/recommend', 200, first.access, 'POST', recommend),
  ready,
);
await call(validatePath, 409, first.access, 'POST', {
  version: 13,
  documentVersionNo: 2,
  status: 'OBSERVED',
  reason: 'Frozen',
});
await call(appPath + '/cancel', 409, client, 'POST', {
  version: 13,
  confirmed: true,
  requestKey: randomUUID(),
});
const result = await call(reviewPath, 200, supervisor.access);
assert.equal(result.recommendation.recommendation, 'APPROVE');
assert.equal(result.status, 'LISTA_DECISION');
assert.deepEqual(
  (await call(appPath + '/history', 200, client)).items.map((h) => h.command),
  ['CREATE', 'SEND', 'ASSIGN', 'REASSIGN', 'REQUEST_CORRECTION', 'RESEND', 'ASSIGN', 'RECOMMEND'],
);
const cancel = await draft('0');
await call(cancel.reviewPath + '/assign', 200, supervisor.access, 'POST', {
  version: 3,
  analystId: second.id,
  requestKey: randomUUID(),
});
const zero = await call(cancel.reviewPath, 200, second.access);
assert.equal(zero.indicators.debtRatioPct, null);
assert.ok(zero.indicators.alerts.includes('NEGATIVE_AVAILABLE'));
await call(cancel.appPath + '/cancel', 200, client, 'POST', {
  version: 4,
  confirmed: true,
  requestKey: randomUUID(),
});
await call(cancel.reviewPath, 404, second.access);
console.log(
  'PASS: assignment, reassignment, scoped documents, pending/observed/valid evidence, correction and resend, descriptive financial indicators, human recommendation, idempotency and review cancellation.',
);

if (process.argv.includes('--decision')) {
  const approve = {
    version: 13,
    evaluationId: result.recommendation.id,
    outcome: 'APPROVE',
    reason: 'Synthetic independent supervisor approval',
    confirmed: true,
    requestKey: randomUUID(),
  };
  const path = reviewPath + '/decision';
  await call(path, 404, supervisor.access);
  await call(appPath + '/decision', 404, client);
  await call(path, 401, undefined, 'POST', approve);
  for (const access of [first.access, client, admin]) {
    await call(path, 403, access, 'POST', approve);
  }
  for (const patch of [
    { confirmed: false },
    { confirmed: 'true' },
    { confirmed: undefined },
    { reason: '   ' },
    { outcome: 'APROBADA' },
    { evaluationId: 'bad' },
    { supervisorId: supervisor.id },
  ]) {
    await call(path, 400, supervisor.access, 'POST', { ...approve, ...patch });
  }
  await call(path, 409, supervisor.access, 'POST', { ...approve, evaluationId: randomUUID() });
  await call(path, 409, supervisor.access, 'POST', { ...approve, version: 12 });
  // Historical separation survives a role change.
  await call('/admin/accounts/' + second.id, 200, admin, 'PATCH', { role: 'SUPERVISOR' });
  second.access = await login(second.cred);
  await call(path, 403, second.access, 'POST', approve);
  const [x, y] = await Promise.all([
    call(path, 200, supervisor.access, 'POST', approve),
    call(path, 200, supervisor.access, 'POST', approve),
  ]);
  assert.deepEqual(x, y);
  assert.deepEqual(x, { id: a.id, status: 'APROBADA', version: 14 });
  await call(path, 409, supervisor.access, 'POST', { ...approve, outcome: 'REJECT' });
  await call(path, 409, supervisor.access, 'POST', { ...approve, reason: 'Other reason' });
  await call(path, 409, supervisor.access, 'POST', {
    ...approve,
    version: 14,
    requestKey: randomUUID(),
  });
  const publicResult = await call(appPath + '/decision', 200, client);
  assert.equal(publicResult.outcome, 'APPROVE');
  assert.equal(publicResult.reason, approve.reason);
  assert.equal(publicResult.revisionNo, 2);
  assert.ok(publicResult.confirmedAt);
  assert.deepEqual(
    Object.keys(publicResult).sort(),
    ['confirmedAt', 'id', 'outcome', 'reason', 'revisionNo', 'status', 'version'].sort(),
  );
  const internal = await call(path, 200, supervisor.access);
  assert.equal(internal.supervisorId, supervisor.id);
  assert.equal(internal.evaluationId, approve.evaluationId);
  await call(path, 403, client);
  await call(reviewPath, 404, first.access);
  await download(first.access, 2, 404);
  await call(appPath + '/cancel', 409, client, 'POST', {
    version: 14,
    confirmed: true,
    requestKey: randomUUID(),
  });
  assert.equal((await call(appPath + '/history', 200, client)).items.at(-1).command, 'APPROVE');

  const reject = await draft();
  const rejectPath = reject.reviewPath + '/decision';
  await call(rejectPath, 409, supervisor.access, 'POST', {
    ...approve,
    version: 3,
    requestKey: randomUUID(),
  });
  await call(reject.reviewPath + '/assign', 200, supervisor.access, 'POST', {
    version: 3,
    analystId: first.id,
    requestKey: randomUUID(),
  });
  await call(
    reject.reviewPath + '/documents/' + reject.doc.documentId + '/validate',
    200,
    first.access,
    'POST',
    {
      version: 4,
      documentVersionNo: 1,
      status: 'VALID',
    },
  );
  await call(reject.reviewPath + '/recommend', 200, first.access, 'POST', {
    version: 5,
    recommendation: 'APPROVE',
    reason: 'Synthetic recommendation',
    requestKey: randomUUID(),
  });
  const proposed = await call(reject.reviewPath, 200, supervisor.access);
  const rejectCommand = {
    version: 6,
    evaluationId: proposed.recommendation.id,
    outcome: 'REJECT',
    reason: 'Synthetic supervisor disagrees after independent review',
    confirmed: true,
    requestKey: randomUUID(),
  };
  const races = await Promise.all([
    call(rejectPath, [200, 409], supervisor.access, 'POST', rejectCommand),
    call(rejectPath, [200, 409], second.access, 'POST', {
      ...rejectCommand,
      requestKey: randomUUID(),
    }),
  ]);
  assert.deepEqual(races.map((r) => r.status).sort(), [200, 409]);
  assert.equal(races.find((r) => r.status === 200).body.status, 'RECHAZADA');
  assert.equal((await call(reject.appPath + '/decision', 200, client)).outcome, 'REJECT');
  assert.equal(
    (await call(reject.appPath + '/history', 200, client)).items.at(-1).command,
    'REJECT',
  );
  assert.ok(
    !(await call('/reviews', 200, supervisor.access)).items.some(
      (r) => r.id === a.id || r.id === reject.a.id,
    ),
  );
  console.log(
    'PASS: independent final confirmation, approve/reject, disagreement, replay and race, scoped read, immutable terminal workflow.',
  );
}

import { setTimeout as delay } from 'node:timers/promises';

const target = process.env.SMOKE_URL ?? 'http://127.0.0.1:8080';
const deadline = Date.now() + 120_000;

async function smoke() {
  const options = { signal: AbortSignal.timeout(5000) };
  const [page, live, ready, storage, spec] = await Promise.all([
    fetch(target, options),
    fetch(`${target}/api/v1/health/live`, options),
    fetch(`${target}/api/v1/health/ready`, options),
    fetch(`${target}/api/v1/health/storage`, options),
    fetch(`${target}/api/docs-json`, options),
  ]);
  if (![page, live, ready, storage, spec].every((response) => response.ok)) return false;
  const [html, liveness, readiness, storageReadiness, openapi] = await Promise.all([
    page.text(),
    live.json(),
    ready.json(),
    storage.json(),
    spec.json(),
  ]);
  return (
    html.includes('CreditFlow') &&
    liveness.status === 'ok' &&
    readiness.status === 'ready' &&
    readiness.database === 'ready' &&
    storageReadiness.storage === 'ready' &&
    Object.hasOwn(openapi.paths, '/api/v1/health/ready')
  );
}

let passed = false;
while (Date.now() < deadline) {
  try {
    if (await smoke()) {
      passed = true;
      break;
    }
  } catch {
    // Services may still be starting; do not emit sensitive connection details.
  }
  await delay(3000);
}
if (passed) {
  console.log(
    'PASS: web, proxy, API liveness, migrated database readiness, private storage, OpenAPI.',
  );
} else {
  console.error('FAIL: services did not become ready within 120 seconds.');
  process.exitCode = 1;
}

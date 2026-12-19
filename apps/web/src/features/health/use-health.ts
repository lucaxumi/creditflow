import { useEffect, useState } from 'react';

export type ServiceState = 'checking' | 'online' | 'offline' | 'unknown';
export interface HealthState {
  api: ServiceState;
  database: ServiceState;
  checkedAt: Date | null;
}

const pending: HealthState = { api: 'checking', database: 'checking', checkedAt: null };

async function readStatus(path: string, signal: AbortSignal): Promise<unknown> {
  try {
    const response = await fetch(path, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function hasStatus(
  value: unknown,
  expected: string,
  extra: string,
  expectedExtra: string,
): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    value.status === expected &&
    extra in value &&
    (value as Record<string, unknown>)[extra] === expectedExtra
  );
}

export function useHealth() {
  const [state, setState] = useState<HealthState>(pending);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let mounted = true;

    void Promise.all([
      readStatus('/api/v1/health/live', controller.signal),
      readStatus('/api/v1/health/ready', controller.signal),
    ]).then(([live, ready]) => {
      if (!mounted) return;
      const databaseReady = hasStatus(ready, 'ready', 'database', 'ready');
      const apiReady = hasStatus(live, 'ok', 'service', 'creditflow-api');
      setState({
        api: apiReady || databaseReady ? 'online' : 'offline',
        database: databaseReady ? 'online' : apiReady ? 'offline' : 'unknown',
        checkedAt: new Date(),
      });
      window.clearTimeout(timeout);
    });

    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function refresh() {
    setState(pending);
    setAttempt((value) => value + 1);
  }

  return { state, refresh };
}

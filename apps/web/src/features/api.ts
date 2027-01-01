import { useCallback, useRef } from 'react';
import { restore } from './auth/session';

export class ApiError extends Error {
  constructor(readonly status: number) {
    super('API request failed');
  }
}

// Access tokens are short lived: renew once on 401 and retry.
export function useApi(accessToken: string) {
  const token = useRef(accessToken);
  return useCallback(async <T>(path: string, method = 'GET', body?: object): Promise<T> => {
    const send = () => {
      const file = body instanceof FormData;
      return fetch('/api/v1' + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + token.current,
          ...(body && !file ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: file ? body : JSON.stringify(body) } : {}),
      });
    };
    let response = await send();
    if (response.status === 401) {
      const renewed = await restore();
      if (renewed) {
        token.current = renewed.accessToken;
        response = await send();
      }
    }
    if (!response.ok) throw new ApiError(response.status);
    if (response.status === 204) return undefined as T;
    if (path.endsWith('/content') || path.startsWith('/reports/export'))
      return (await response.blob()) as T;
    return (await response.json()) as T;
  }, []);
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  readonly databaseUrl: string;
  readonly port: number;
  readonly host: '127.0.0.1' | '0.0.0.0';
  readonly jwtSecret: string;
  readonly authOrigins: readonly string[];
  readonly localHttp: boolean;
  readonly mail?: { readonly apiUrl: string; readonly appUrl: string };
  readonly storage?: {
    readonly endpoint: string;
    readonly accessKey: string;
    readonly secretKey: string;
  };
  readonly nodeEnv: 'development' | 'test' | 'production';
}

export function readEnvironment(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  try {
    const url = new URL(databaseUrl);
    if (
      !['postgresql:', 'postgres:'].includes(url.protocol) ||
      !url.hostname ||
      url.pathname.length < 2 ||
      !url.username ||
      !url.password
    ) {
      throw new Error();
    }
  } catch {
    // Never expose credential-bearing URLs in startup logs.
    throw new Error('DATABASE_URL must be an authenticated PostgreSQL URL');
  }
  const rawPort = env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const host = env.HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== '0.0.0.0') {
    throw new Error('HOST must be 127.0.0.1 or 0.0.0.0');
  }
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (nodeEnv !== 'development' && nodeEnv !== 'test' && nodeEnv !== 'production') {
    throw new Error('NODE_ENV must be development, test or production');
  }
  const jwtSecret = env.AUTH_JWT_SECRET ?? '';
  if (!/^[0-9a-f]{64}$/.test(jwtSecret)) {
    throw new Error('AUTH_JWT_SECRET must contain 32 random bytes encoded in hex');
  }
  const localHttp = env.AUTH_LOCAL_HTTP === '1';
  if (env.AUTH_LOCAL_HTTP !== '1' && env.AUTH_LOCAL_HTTP !== '0') {
    throw new Error('AUTH_LOCAL_HTTP must be explicitly 0 or 1');
  }
  const authOrigins = (env.AUTH_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim());
  for (const origin of authOrigins) {
    try {
      const parsed = new URL(origin);
      if (
        parsed.origin !== origin ||
        (localHttp
          ? parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname)
          : parsed.protocol !== 'https:')
      )
        throw new Error();
    } catch {
      throw new Error('AUTH_ALLOWED_ORIGINS must contain exact trusted origins');
    }
  }
  const storageValues = [env.S3_ENDPOINT, env.S3_ACCESS_KEY, env.S3_SECRET_KEY];
  let storage: AppConfig['storage'];
  if (storageValues.some(Boolean) || nodeEnv === 'production') {
    const [endpoint, accessKey, secretKey] = storageValues;
    try {
      const url = new URL(endpoint ?? '');
      if (
        !accessKey ||
        !/^[-a-zA-Z0-9]{16,64}$/.test(accessKey) ||
        !secretKey ||
        !/^[a-zA-Z0-9+/=_-]{32,128}$/.test(secretKey) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash ||
        (url.protocol !== 'https:' &&
          !(
            localHttp &&
            url.protocol === 'http:' &&
            ['storage', '127.0.0.1', 'localhost'].includes(url.hostname)
          ))
      )
        throw new Error();
      storage = Object.freeze({ endpoint: url.origin, accessKey, secretKey });
    } catch {
      throw new Error(
        'S3_ENDPOINT and strong S3 credentials are required; non-local storage requires HTTPS',
      );
    }
  }
  // Test mail only: the sole accepted destination is a local Mailpit.
  let mail: AppConfig['mail'];
  if (env.MAILPIT_URL) {
    const url = new URL(env.MAILPIT_URL);
    const appUrl = authOrigins[0]!;
    if (url.protocol !== 'http:' || !['mailpit', '127.0.0.1', 'localhost'].includes(url.hostname))
      throw new Error('MAILPIT_URL must point to a local Mailpit');
    mail = Object.freeze({ apiUrl: url.origin, appUrl });
  }

  return Object.freeze({
    databaseUrl,
    port,
    host,
    nodeEnv,
    jwtSecret,
    authOrigins: Object.freeze(authOrigins),
    localHttp,
    ...(storage ? { storage } : {}),
    ...(mail ? { mail } : {}),
  });
}

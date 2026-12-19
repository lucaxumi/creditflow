export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  readonly databaseUrl: string;
  readonly port: number;
  readonly host: '127.0.0.1' | '0.0.0.0';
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
  return Object.freeze({ databaseUrl, port, host, nodeEnv });
}

import { readEnvironment } from '../src/config/environment';

const fixture = {
  DATABASE_URL: 'postgresql://demo:example@localhost:5432/demo',
  AUTH_JWT_SECRET: 'ab'.repeat(32),
  AUTH_ALLOWED_ORIGINS: 'http://127.0.0.1:8080',
  AUTH_LOCAL_HTTP: '1',
};

describe('environment configuration', () => {
  it('parses valid configuration with safe local defaults', () => {
    expect(readEnvironment(fixture)).toEqual({
      databaseUrl: fixture.DATABASE_URL,
      port: 3000,
      host: '127.0.0.1',
      nodeEnv: 'development',
      jwtSecret: fixture.AUTH_JWT_SECRET,
      authOrigins: [fixture.AUTH_ALLOWED_ORIGINS],
      localHttp: true,
    });
  });

  it.each([
    {},
    { DATABASE_URL: 'not-a-url' },
    { DATABASE_URL: 'http://user:example@localhost/demo' },
    { DATABASE_URL: 'postgresql://localhost/demo' },
  ])('rejects missing or invalid database configuration', (env) => {
    expect(() => readEnvironment(env)).toThrow('DATABASE_URL');
  });

  it.each(['0', '65536', 'abc', '1.5', '3000x'])('rejects invalid port %s', (PORT) => {
    expect(() => readEnvironment({ ...fixture, PORT })).toThrow('PORT');
  });

  it('requires a random-format signing secret and explicit origin configuration', () => {
    expect(() => readEnvironment({ ...fixture, AUTH_JWT_SECRET: '' })).toThrow('AUTH_JWT_SECRET');
    expect(() =>
      readEnvironment({ ...fixture, AUTH_ALLOWED_ORIGINS: 'https://www.example.com' }),
    ).toThrow('AUTH_ALLOWED_ORIGINS');
    expect(() => readEnvironment({ ...fixture, AUTH_LOCAL_HTTP: '0' })).toThrow(
      'AUTH_ALLOWED_ORIGINS',
    );
    expect(
      readEnvironment({
        ...fixture,
        AUTH_LOCAL_HTTP: '0',
        AUTH_ALLOWED_ORIGINS: 'https://creditflow.example',
      }).localHttp,
    ).toBe(false);
  });

  it('rejects unsupported runtime environment and host', () => {
    expect(() => readEnvironment({ ...fixture, NODE_ENV: 'staging' })).toThrow('NODE_ENV');
    expect(() => readEnvironment({ ...fixture, HOST: 'public.example' })).toThrow('HOST');
  });

  it('rejects partial storage credentials and disallows insecure remote configuration', () => {
    expect(() => readEnvironment({ ...fixture, S3_ENDPOINT: 'http://storage:9000' })).toThrow(
      'S3_ENDPOINT',
    );
    const storage = {
      S3_ENDPOINT: 'http://storage:9000',
      S3_ACCESS_KEY: 'a'.repeat(32),
      S3_SECRET_KEY: 'b'.repeat(64),
    };
    expect(readEnvironment({ ...fixture, ...storage }).storage?.endpoint).toBe(
      'http://storage:9000',
    );
    expect(() =>
      readEnvironment({ ...fixture, ...storage, S3_ENDPOINT: 'http://example.test:9000' }),
    ).toThrow('HTTPS');
    expect(() => readEnvironment({ ...fixture, NODE_ENV: 'production' })).toThrow('S3_ENDPOINT');
  });
});

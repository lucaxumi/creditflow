import { readEnvironment } from '../src/config/environment';

const fixture = { DATABASE_URL: 'postgresql://demo:example@localhost:5432/demo' };

describe('environment configuration', () => {
  it('parses valid configuration with safe local defaults', () => {
    expect(readEnvironment(fixture)).toEqual({
      databaseUrl: fixture.DATABASE_URL,
      port: 3000,
      host: '127.0.0.1',
      nodeEnv: 'development',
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

  it('rejects unsupported runtime environment and host', () => {
    expect(() => readEnvironment({ ...fixture, NODE_ENV: 'staging' })).toThrow('NODE_ENV');
    expect(() => readEnvironment({ ...fixture, HOST: 'public.example' })).toThrow('HOST');
  });
});

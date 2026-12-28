import { readEnvironment } from '../src/config/environment';
import { AttemptLimiter } from '../src/modules/identity/attempt-limiter';
import { PasswordResetService } from '../src/modules/identity/password-reset.service';

const env = {
  DATABASE_URL: 'postgresql://demo:demo@localhost/demo',
  AUTH_JWT_SECRET: 'ab'.repeat(32),
  AUTH_LOCAL_HTTP: '1',
  AUTH_ALLOWED_ORIGINS: 'http://127.0.0.1:8080',
};

describe('Password recovery', () => {
  it('only accepts a local test mail server', () => {
    expect(() => readEnvironment({ ...env, MAILPIT_URL: 'http://mail.example.com' })).toThrow();
    expect(readEnvironment({ ...env, MAILPIT_URL: 'http://mailpit:8025' }).mail).toEqual({
      apiUrl: 'http://mailpit:8025',
      appUrl: 'http://127.0.0.1:8080',
    });
  });

  it('limits link requests per address of origin', () => {
    const service = new PasswordResetService({} as never, new AttemptLimiter(), {} as never);
    jest.spyOn(service, 'issue').mockResolvedValue();
    for (let i = 0; i < 5; i++) service.request('a@example.test', 'ip', 'c');
    expect(() => service.request('a@example.test', 'ip', 'c')).toThrow('Too many attempts');
  });

  it('rejects an unknown token', async () => {
    const db = { passwordResetTokens: { findUnique: jest.fn().mockResolvedValue(null) } };
    const service = new PasswordResetService(db as never, new AttemptLimiter(), {} as never);
    await expect(service.reset('0'.repeat(64), 'x'.repeat(12), 'ip', 'c')).rejects.toThrow(
      'Invalid or expired',
    );
  });
});

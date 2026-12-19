import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { APP_CONFIG } from '../src/config/environment';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { IdentityService } from '../src/modules/identity/identity.service';
import { PrismaService } from '../src/infrastructure/persistence/prisma.service';
import { AttemptLimiter } from '../src/modules/identity/attempt-limiter';
import {
  csrfToken,
  makeAccessToken,
  parseAccessToken,
  passwordHash,
  passwordMatches,
  digest,
} from '../src/modules/identity/credentials';

const secret = 'ab'.repeat(32),
  origin = 'http://127.0.0.1:8080';
const id = randomUUID(),
  family = randomUUID(),
  raw = 'cd'.repeat(32);
const user = { id, email: 'demo@example.test', role: 'CLIENT', active: true };
const issued = {
  session: { accessToken: makeAccessToken(secret, id, family), expiresIn: 600, user },
  refresh: raw,
  expiresAt: new Date(Date.now() + 60000),
};
const cookies = `cf_refresh=${raw}; cf_csrf=${csrfToken(secret, raw)}`;
const credentials = { email: 'Demo@Example.Test', password: 'only-a-demo-test!' };

describe('identity cryptography and bounded limiter', () => {
  it('hashes independently salted passwords using Argon2id', async () => {
    const first = await passwordHash(credentials.password),
      second = await passwordHash(credentials.password);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toEqual(second);
    expect(await passwordMatches(first, credentials.password)).toBe(true);
    expect(await passwordMatches(first, 'wrong')).toBe(false);
    expect(await passwordMatches('malformed', credentials.password)).toBe(false);
  });
  it('validates JWT claims and rejects a changed secret, expiration and wrong audience', () => {
    const access = makeAccessToken(secret, id, family);
    expect(parseAccessToken(secret, access)).toEqual({ userId: id, familyId: family });
    expect(() => parseAccessToken('ff'.repeat(32), access)).toThrow();
    const fake = (audience: string, expiresIn: number) =>
      jwt.sign({ sid: family }, Buffer.from(secret, 'hex'), {
        algorithm: 'HS256',
        subject: id,
        issuer: 'creditflow',
        audience,
        expiresIn,
      });
    expect(() => parseAccessToken(secret, fake('other', 600))).toThrow();
    expect(() => parseAccessToken(secret, fake('creditflow-api', -1))).toThrow();
    expect(digest(raw)).toMatch(/^[a-f0-9]{64}$/);
  });
  it('limits 5 failures, allows another key, restores capacity after the window', () => {
    jest.useFakeTimers();
    try {
      const limiter = new AttemptLimiter();
      for (let i = 0; i < 5; i++) limiter.begin('account')();
      expect(() => limiter.begin('account')).toThrow('Too many attempts');
      limiter.begin('different')();
      jest.advanceTimersByTime(15 * 60 * 1000 + 1);
      expect(() => limiter.begin('account')()).not.toThrow();
    } finally {
      jest.useRealTimers();
    }
  });
  it('reserves concurrent attempts before verification and releases successful slots', () => {
    const limiter = new AttemptLimiter();
    const reserved = Array.from({ length: 5 }, () => limiter.begin('account'));
    expect(() => limiter.begin('account')).toThrow();
    reserved[0]?.(true);
    expect(() => limiter.begin('account')()).not.toThrow();
    reserved.slice(1).forEach((f) => f());
  });
});

describe('identity HTTP contract with service substitute', () => {
  let app: INestApplication;
  const service = {
    register: jest.fn().mockResolvedValue(user),
    login: jest.fn().mockResolvedValue(issued),
    refresh: jest.fn().mockResolvedValue(issued),
    logout: jest.fn().mockResolvedValue(undefined),
    principal: jest.fn().mockResolvedValue({ ...user, familyId: family }),
    listInternal: jest.fn().mockResolvedValue([]),
    createInternal: jest.fn(),
    updateInternal: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({
        jwtSecret: secret,
        authOrigins: [origin],
        localHttp: true,
        databaseUrl: 'postgresql://demo:demo@localhost/demo',
        nodeEnv: 'test',
        host: '127.0.0.1',
        port: 3000,
      })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(IdentityService)
      .useValue(service)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('normalizes synthetic email and does not allow role injection', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ ...credentials, role: 'ADMIN' })
      .expect(400);
    expect(service.register).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send(credentials)
      .expect(201);
    expect(service.register.mock.calls[0]?.[0]).toMatchObject({ email: 'demo@example.test' });
  });
  it('rejects non-demo emails and untrusted origins', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ ...credentials, email: 'demo@gmail.com' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://untrusted.example')
      .send(credentials)
      .expect(403);
    expect(service.login).not.toHaveBeenCalled();
  });
  it('delivers refresh only in an HttpOnly cookie and not in the JSON response', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send(credentials)
      .expect(200);
    const setCookies = response.headers['set-cookie'] as unknown as string[];
    expect(setCookies[0]).toContain('HttpOnly');
    expect(setCookies[0]).toContain('SameSite=Strict');
    expect(response.text).not.toContain(raw);
    expect(response.headers['cache-control']).toBe('no-store');
  });
  it('rejects refresh without CSRF or with a foreign origin', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', cookies)
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken(secret, raw))
      .expect(403);
    expect(service.refresh).not.toHaveBeenCalled();
  });
  it('passes correctly bound CSRF and refresh credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken(secret, raw))
      .expect(200);
    expect(service.refresh).toHaveBeenCalledWith(raw, expect.any(String));
  });
  it('requires authentication and denies client access to administrative routes', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + issued.session.accessToken)
      .expect(200, user);
    await request(app.getHttpServer())
      .get('/api/v1/admin/accounts')
      .set('Authorization', 'Bearer ' + issued.session.accessToken)
      .expect(403);
    expect(service.listInternal).not.toHaveBeenCalled();
  });
});

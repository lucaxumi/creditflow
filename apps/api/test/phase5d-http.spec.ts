import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { APP_CONFIG } from '../src/config/environment';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { IdentityService } from '../src/modules/identity/identity.service';
import { PrismaService } from '../src/infrastructure/persistence/prisma.service';
import { makeAccessToken } from '../src/modules/identity/credentials';
import { ReviewService } from '../src/modules/reviews/review.service';

describe('Review API authorization and DTO boundary', () => {
  let app: INestApplication;
  const id = randomUUID(),
    familyId = randomUUID(),
    appId = randomUUID(),
    docId = randomUUID();
  const secret = 'ab'.repeat(32),
    token = makeAccessToken(secret, id, familyId);
  const path = '/api/v1/reviews/' + appId;
  const identity = { principal: jest.fn() };
  const reviews = {
    analysts: jest.fn().mockResolvedValue({}),
    queue: jest.fn().mockResolvedValue({}),
    detail: jest.fn().mockResolvedValue({}),
    assign: jest.fn().mockResolvedValue({}),
    validateDocument: jest.fn().mockResolvedValue({}),
    requestCorrection: jest.fn().mockResolvedValue({}),
    recommend: jest.fn().mockResolvedValue({}),
  };
  const role = (role: string) =>
    identity.principal.mockResolvedValue({
      id,
      familyId,
      role,
      active: true,
      email: 'review@example.test',
    });
  const post = (url: string) =>
    request(app.getHttpServer())
      .post(url)
      .set('Authorization', 'Bearer ' + token);
  const get = (url: string) =>
    request(app.getHttpServer())
      .get(url)
      .set('Authorization', 'Bearer ' + token);
  const base = { version: 4, requestKey: randomUUID() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({
        jwtSecret: secret,
        authOrigins: ['http://127.0.0.1:8080'],
        localHttp: true,
        databaseUrl: 'postgresql://demo:demo@localhost/demo',
        nodeEnv: 'test',
        host: '127.0.0.1',
        port: 3000,
      })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(IdentityService)
      .useValue(identity)
      .overrideProvider(ReviewService)
      .useValue(reviews)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());
  it('denies unprivileged and anonymous requests', async () => {
    await request(app.getHttpServer()).get(path).expect(401);
    for (const r of ['CLIENT', 'ADVISOR', 'ADMIN', 'AUDITOR']) {
      role(r);
      await get(path).expect(403);
      await post(path + '/assign')
        .send({ ...base, analystId: randomUUID() })
        .expect(403);
    }
    expect(reviews.detail).not.toHaveBeenCalled();
    expect(reviews.assign).not.toHaveBeenCalled();
  });
  it('enforces supervisor role for assignment and analyst role for human recommendation', async () => {
    const assign = { ...base, analystId: randomUUID() };
    role('ANALYST');
    await post(path + '/assign')
      .send(assign)
      .expect(403);
    await get('/api/v1/reviews/analysts').expect(403);
    role('SUPERVISOR');
    await post(path + '/recommend')
      .send({ ...base, recommendation: 'APPROVE', reason: 'demo' })
      .expect(403);
    await post(path + '/assign')
      .send({ ...assign, status: 'APROBADA' })
      .expect(400);
    await post(path + '/assign')
      .send(assign)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(reviews.assign).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      appId,
      expect.objectContaining(assign),
      expect.any(String),
      'ASSIGN',
    );
  });
  it('rejects absent or blank observations and non-current version fields at DTO boundary', async () => {
    role('ANALYST');
    const route = path + '/documents/' + docId + '/validate';
    await post(route).send({ version: 5, documentVersionNo: 1, status: 'OBSERVED' }).expect(400);
    await post(route)
      .send({ version: 5, documentVersionNo: 1, status: 'OBSERVED', reason: '   ' })
      .expect(400);
    await post(route).send({ version: 5, documentVersionNo: 0, status: 'VALID' }).expect(400);
    expect(reviews.validateDocument).not.toHaveBeenCalled();
    await post(route).send({ version: 5, documentVersionNo: 1, status: 'PENDING' }).expect(200);
  });
  it('rejects whitespace-only reasons and fabricated automatic recommendations', async () => {
    role('ANALYST');
    await post(path + '/correction')
      .send({ ...base, reason: '   ' })
      .expect(400);
    await post(path + '/recommend')
      .send({ ...base, reason: 'demo', recommendation: 'AUTOMATIC' })
      .expect(400);
    await post(path + '/recommend')
      .send({ ...base, reason: 'demo', recommendation: 'APPROVE', debtRatioPct: 0 })
      .expect(400);
    expect(reviews.recommend).not.toHaveBeenCalled();
    await post(path + '/recommend')
      .send({ ...base, reason: 'demo', recommendation: 'REJECT' })
      .expect(200);
  });
  it('validates queue cursor and excludes terminal state filters', async () => {
    role('SUPERVISOR');
    await get('/api/v1/reviews?status=APROBADA').expect(400);
    await get('/api/v1/reviews?after=invalid').expect(400);
    await get('/api/v1/reviews?status=ENVIADA').expect(200).expect('Cache-Control', 'no-store');
  });
});

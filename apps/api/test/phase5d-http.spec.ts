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
import { ApplicationService } from '../src/modules/applications/application.service';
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
    decide: jest.fn().mockResolvedValue({}),
    decision: jest.fn().mockResolvedValue({}),
  };
  const applications = { decision: jest.fn().mockResolvedValue({}) };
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
      .overrideProvider(ApplicationService)
      .useValue(applications)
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

  it('requires supervisor, exact boolean confirmation and a current evaluation reference', async () => {
    const decision = {
      ...base,
      evaluationId: randomUUID(),
      outcome: 'APPROVE',
      confirmed: true,
      reason: 'Synthetic reason',
    };
    await request(app.getHttpServer())
      .post(path + '/decision')
      .send(decision)
      .expect(401);
    for (const r of ['ANALYST', 'ADMIN', 'AUDITOR', 'CLIENT', 'ADVISOR']) {
      role(r);
      await post(path + '/decision')
        .send(decision)
        .expect(403);
      await get(path + '/decision').expect(403);
    }
    role('SUPERVISOR');
    for (const invalid of [
      { ...decision, confirmed: undefined },
      { ...decision, confirmed: false },
      { ...decision, confirmed: 'true' },
      { ...decision, evaluationId: 'invalid' },
      { ...decision, outcome: 'AUTOMATIC' },
      { ...decision, reason: '   ' },
      { ...decision, reason: 'x'.repeat(1001) },
      { ...decision, supervisorId: id },
      { ...decision, version: -1 },
    ]) {
      await post(path + '/decision')
        .send(invalid)
        .expect(400);
    }
    expect(reviews.decide).not.toHaveBeenCalled();
    await post(path + '/decision')
      .send(decision)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(reviews.decide).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      appId,
      expect.objectContaining(decision),
      expect.any(String),
    );
    await get(path + '/decision')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(reviews.decision).toHaveBeenCalledWith(expect.objectContaining({ id }), appId);
  });
  it('keeps the client/advisor result route separate from internal evidence', async () => {
    const publicPath = '/api/v1/applications/' + appId + '/decision';
    for (const r of ['ANALYST', 'SUPERVISOR', 'ADMIN', 'AUDITOR']) {
      role(r);
      await get(publicPath).expect(403);
    }
    expect(applications.decision).not.toHaveBeenCalled();
    for (const r of ['CLIENT', 'ADVISOR']) {
      role(r);
      await get(publicPath).expect(200).expect('Cache-Control', 'no-store');
      expect(applications.decision).toHaveBeenCalledWith(
        expect.objectContaining({ id, role: r }),
        appId,
      );
    }
  });
});

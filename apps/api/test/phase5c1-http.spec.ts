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

const secret = 'ab'.repeat(32),
  id = randomUUID(),
  familyId = randomUUID();
const token = makeAccessToken(secret, id, familyId);
const appId = randomUUID();
const draft = {
  customerId: randomUUID(),
  productVersionId: randomUUID(),
  requestKey: randomUUID(),
  amount: '1000000',
  termMonths: 12,
};
const finance = {
  version: 0,
  monthlyIncome: '0',
  essentialExpenses: '1000000',
  existingInstallments: '0',
};

describe('Phase 5C.1 HTTP input and role boundaries', () => {
  let app: INestApplication;
  const identity = { principal: jest.fn() };
  const service = {
    create: jest.fn().mockResolvedValue({}),
    list: jest.fn().mockResolvedValue({}),
    detail: jest.fn().mockResolvedValue({}),
    history: jest.fn().mockResolvedValue({}),
    edit: jest.fn().mockResolvedValue({}),
    capture: jest.fn().mockResolvedValue({}),
    cancel: jest.fn().mockResolvedValue({}),
  };
  const role = (role: string) =>
    identity.principal.mockResolvedValue({
      id,
      familyId,
      role,
      active: true,
      email: 'demo@example.test',
    });
  const api = () => request(app.getHttpServer());
  const post = (path: string) =>
    api()
      .post('/api/v1/applications' + path)
      .set('Authorization', 'Bearer ' + token);
  const put = (path: string) =>
    api()
      .put('/api/v1/applications' + path)
      .set('Authorization', 'Bearer ' + token);
  const get = (path: string) =>
    api()
      .get('/api/v1/applications' + path)
      .set('Authorization', 'Bearer ' + token);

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
      .useValue(service)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('requires a valid principal and denies staff without application scope', async () => {
    await api().get('/api/v1/applications').expect(401);
    for (const denied of ['ADMIN', 'AUDITOR', 'ANALYST', 'SUPERVISOR']) {
      role(denied);
      await get('').expect(403);
      await post('').send(draft).expect(403);
    }
    expect(service.create).not.toHaveBeenCalled();
  });
  it('rejects supplied status, actor, rate and noncanonical monetary values', async () => {
    role('CLIENT');
    for (const extra of [
      { status: 'APROBADA' },
      { createdBy: id },
      { annualEffectiveRate: '0' },
      { amount: 1000000 },
      { amount: '-1' },
      { amount: '1.5' },
      { requestKey: 'bad' },
      { termMonths: 0 },
    ]) {
      await post('')
        .send({ ...draft, ...extra })
        .expect(400);
    }
    expect(service.create).not.toHaveBeenCalled();
    await post('').send(draft).expect(201);
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ id, role: 'CLIENT' }),
      expect.objectContaining(draft),
      expect.any(String),
    );
  });
  it('allows zero monthly income but rejects negative, decimal, numeric and oversized input', async () => {
    role('ADVISOR');
    for (const invalid of [
      { monthlyIncome: '-1' },
      { monthlyIncome: 0 },
      { monthlyIncome: '1.2' },
      { monthlyIncome: '9999999999999999999' },
      { version: -1 },
      { version: '0' },
      { version: 2147483647 },
      { recommendation: 'APPROVE' },
    ]) {
      await put('/' + appId + '/finance')
        .send({ ...finance, ...invalid })
        .expect(400);
    }
    expect(service.capture).not.toHaveBeenCalled();
    await put('/' + appId + '/finance')
      .send(finance)
      .expect(200);
    expect(service.capture).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'ADVISOR' }),
      appId,
      expect.objectContaining(finance),
      expect.any(String),
    );
  });
  it('requires explicit confirmation and allows cancellation only by a client', async () => {
    const body = { version: 1, requestKey: randomUUID(), confirmed: true };
    role('ADVISOR');
    await post('/' + appId + '/cancel')
      .send(body)
      .expect(403);
    role('CLIENT');
    await post('/' + appId + '/cancel')
      .send({ ...body, confirmed: false })
      .expect(400);
    await post('/' + appId + '/cancel')
      .send({ ...body, confirmed: 'true' })
      .expect(400);
    expect(service.cancel).not.toHaveBeenCalled();
    await post('/' + appId + '/cancel')
      .send(body)
      .expect(200);
  });
  it('checks filters and pagination and prevents caching of authorized data', async () => {
    role('CLIENT');
    await get('?status=APPROVED').expect(400);
    await get('?after=bad').expect(400);
    await get('/bad').expect(400);
    await get('/' + appId + '/history?after=-1').expect(400);
    await get('?status=BORRADOR').expect('Cache-Control', 'no-store').expect(200);
    await get('/' + appId + '/history?after=0').expect(200);
    expect(service.history).toHaveBeenCalledWith(expect.objectContaining({ id }), appId, '0');
  });
});

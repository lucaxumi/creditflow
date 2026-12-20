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
import { CustomerService } from '../src/modules/customers/customer.service';
import { CatalogService } from '../src/modules/catalog/catalog.service';

const secret = 'ab'.repeat(32),
  id = randomUUID(),
  familyId = randomUUID();
const token = makeAccessToken(secret, id, familyId);
const profile = {
  fictionalIdentifier: 'DEMO-ABC-01',
  displayName: 'Persona ficticia',
  category: 'RURAL',
};
const version = {
  minAmount: '500000',
  maxAmount: '20000000',
  minTermMonths: 6,
  maxTermMonths: 36,
  annualEffectiveRate: '0.18',
  requirements: [{ code: 'DEMO-PROOF', label: 'Soporte ficticio', required: true }],
};
const product = { ...version, code: 'DEMO-ABC', name: 'Crédito ficticio' };
const customerId = randomUUID(),
  productId = randomUUID();

describe('Phase 5B HTTP role and DTO boundaries', () => {
  let app: INestApplication;
  const identity = { principal: jest.fn() };
  const customer = {
    createOwn: jest.fn().mockResolvedValue({}),
    own: jest.fn().mockResolvedValue({}),
    find: jest.fn().mockResolvedValue({}),
    list: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    provision: jest.fn().mockResolvedValue({}),
    directory: jest.fn().mockResolvedValue({}),
    assign: jest.fn().mockResolvedValue({}),
  };
  const catalog = {
    create: jest.fn().mockResolvedValue({}),
    newVersion: jest.fn().mockResolvedValue({}),
    list: jest.fn().mockResolvedValue({}),
    version: jest.fn().mockResolvedValue({}),
    history: jest.fn().mockResolvedValue({}),
    simulate: jest.fn().mockResolvedValue({}),
  };
  function role(role: string) {
    identity.principal.mockResolvedValue({
      id,
      familyId,
      email: 'demo@example.test',
      role,
      active: true,
    });
  }
  const post = (path: string) =>
    request(app.getHttpServer())
      .post('/api/v1' + path)
      .set('Authorization', 'Bearer ' + token);
  const get = (path: string) =>
    request(app.getHttpServer())
      .get('/api/v1' + path)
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
      .overrideProvider(CustomerService)
      .useValue(customer)
      .overrideProvider(CatalogService)
      .useValue(catalog)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('rejects unauthenticated access to catalog', async () => {
    await request(app.getHttpServer()).get('/api/v1/catalog/products').expect(401);
  });
  it('rejects injected identity and invalid categories', async () => {
    role('CLIENT');
    await post('/customers/me')
      .send({ ...profile, userId: randomUUID() })
      .expect(400);
    await post('/customers/me')
      .send({ ...profile, category: 'OTHER' })
      .expect(400);
    await post('/customers/me')
      .send({ ...profile, fictionalIdentifier: '123456789' })
      .expect(400);
    expect(customer.createOwn).not.toHaveBeenCalled();
    await post('/customers/me').send(profile).expect(201);
    expect(customer.createOwn).toHaveBeenCalledWith(
      expect.objectContaining({ id, role: 'CLIENT' }),
      expect.objectContaining(profile),
      expect.any(String),
    );
  });
  it('prevents advisor self-assignment and client listing', async () => {
    role('ADVISOR');
    await post('/admin/customer-assignments/' + customerId)
      .send({ advisorId: id })
      .expect(403);
    await post('/customers/me').send(profile).expect(403);
    role('CLIENT');
    await get('/customers').expect(403);
    expect(customer.assign).not.toHaveBeenCalled();
  });
  it('allows admin assignment directory but not customer detail', async () => {
    role('ADMIN');
    await get('/admin/customer-assignments').expect(200);
    await get('/customers/' + customerId).expect(403);
    await post('/admin/customer-assignments/' + customerId)
      .send({ advisorId: id })
      .expect(201);
    expect(customer.assign).toHaveBeenCalled();
  });
  it('rejects non-admin publication and disallows unsafe amount representation', async () => {
    role('CLIENT');
    await post('/catalog/products').send(product).expect(403);
    role('ADMIN');
    await post('/catalog/products')
      .send({ ...product, minAmount: 500000 })
      .expect(400);
    await post('/catalog/products')
      .send({ ...product, annualEffectiveRate: 0.18 })
      .expect(400);
    await post('/catalog/products')
      .send({ ...product, maxTermMonths: 361 })
      .expect(400);
    await post('/catalog/products')
      .send({ ...product, requirements: [{ ...version.requirements[0], unsafe: 'x' }] })
      .expect(400);
    expect(catalog.create).not.toHaveBeenCalled();
    await post('/catalog/products').send(product).expect(201);
    expect(catalog.create).toHaveBeenCalled();
  });
  it('rejects supplied rate in simulation and auditor read access', async () => {
    role('CLIENT');
    await post('/catalog/simulate')
      .send({
        productVersionId: productId,
        amount: '1000000',
        termMonths: 12,
        annualEffectiveRate: '0.01',
      })
      .expect(400);
    await post('/catalog/simulate')
      .send({ productVersionId: productId, amount: 1000000, termMonths: 12 })
      .expect(400);
    await post('/catalog/simulate')
      .send({ productVersionId: productId, amount: '1000000', termMonths: 12 })
      .expect(200);
    role('AUDITOR');
    await get('/catalog/products').expect(403);
    await post('/catalog/simulate')
      .send({ productVersionId: productId, amount: '1000000', termMonths: 12 })
      .expect(403);
  });
  it('validates UUID cursor and positive version pagination', async () => {
    role('ADMIN');
    await get('/catalog/products?after=bad').expect(400);
    await get('/catalog/products/' + productId + '/versions?before=0').expect(400);
    await get('/catalog/products/' + productId + '/versions?before=2147483648').expect(400);
    await get('/catalog/products/' + productId + '/versions?before=2').expect(200);
  });
});

import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG } from '../src/config/environment';
import { configureApp } from '../src/configure-app';
import { ObjectStorage } from '../src/infrastructure/storage/object-storage.service';
import { PrismaService } from '../src/infrastructure/persistence/prisma.service';

describe('health HTTP contract', () => {
  let app: INestApplication;
  const query = jest.fn();
  const storage = { check: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({
        databaseUrl: 'postgresql://demo:example@localhost:5432/demo',
        port: 3000,
        host: '127.0.0.1',
        nodeEnv: 'test',
        jwtSecret: 'ab'.repeat(32),
        authOrigins: ['http://127.0.0.1:8080'],
        localHttp: true,
      })
      .overrideProvider(ObjectStorage)
      .useValue(storage)
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: query })
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => app.close());

  it('serves liveness without querying the database', async () => {
    query.mockRejectedValueOnce(new Error('unavailable'));
    const response = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(response.body).toEqual({ status: 'ok', service: 'creditflow-api' });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(query).not.toHaveBeenCalled();
    query.mockReset();
  });

  it('returns ready for a migrated database', async () => {
    query.mockResolvedValueOnce([{ migrated: true }]);
    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(response.body).toEqual({ status: 'ready', database: 'ready' });
  });

  it('returns 503 if migration is missing', async () => {
    query.mockResolvedValueOnce([{ migrated: false }]);
    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(response.body).toEqual({ status: 'unavailable', database: 'unavailable' });
  });

  it('returns sanitized 503 on database failure', async () => {
    query.mockRejectedValueOnce(new Error('secret-database-detail'));
    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(response.body).toEqual({ status: 'unavailable', database: 'unavailable' });
    expect(response.text).not.toContain('secret-database-detail');
  });

  it('publishes the OpenAPI document with both health routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(response.body.paths).toHaveProperty('/api/v1/health/live');
    expect(response.body.paths).toHaveProperty('/api/v1/health/ready');
  });

  it('requires authentication for application endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/applications').expect(401);
  });

  it('checks storage separately and sanitizes unavailable status', async () => {
    storage.check.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await request(app.getHttpServer())
      .get('/api/v1/health/storage')
      .expect(200, { status: 'ready', storage: 'ready' });
    await request(app.getHttpServer())
      .get('/api/v1/health/storage')
      .expect(503, { status: 'unavailable', storage: 'unavailable' });
  });
});

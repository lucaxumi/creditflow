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
import { NotificationService } from '../src/modules/notifications/notification.service';
import { period, ReportService } from '../src/modules/reports/report.service';

describe('Notifications, audit and reports API boundary', () => {
  let app: INestApplication;
  const id = randomUUID(),
    familyId = randomUUID(),
    secret = 'ab'.repeat(32),
    token = makeAccessToken(secret, id, familyId);
  const identity = { principal: jest.fn() };
  const notifications = {
    list: jest.fn().mockResolvedValue({}),
    markRead: jest.fn().mockResolvedValue(undefined),
  };
  const reports = {
    audit: jest.fn().mockResolvedValue({}),
    operations: jest.fn().mockResolvedValue({}),
    overdue: jest.fn().mockResolvedValue({}),
  };
  const role = (r: string) =>
    identity.principal.mockResolvedValue({
      id,
      familyId,
      role: r,
      active: true,
      email: 'a@example.test',
    });
  const get = (url: string) =>
    request(app.getHttpServer())
      .get('/api/v1/' + url)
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
      .overrideProvider(NotificationService)
      .useValue(notifications)
      .overrideProvider(ReportService)
      .useValue(reports)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('requires authentication', async () => {
    for (const url of ['notifications', 'audit/events', 'reports/operations', 'reports/overdue'])
      await request(app.getHttpServer())
        .get('/api/v1/' + url)
        .expect(401);
  });
  it('limits the audit trail to auditors', async () => {
    for (const r of ['CLIENT', 'ADVISOR', 'ANALYST', 'SUPERVISOR', 'ADMIN']) {
      role(r);
      await get('audit/events').expect(403);
    }
    expect(reports.audit).not.toHaveBeenCalled();
    role('AUDITOR');
    await get('audit/events').expect(200);
  });
  it('limits reports to supervisors and auditors', async () => {
    for (const r of ['CLIENT', 'ADVISOR', 'ANALYST', 'ADMIN']) {
      role(r);
      await get('reports/operations').expect(403);
      await get('reports/overdue').expect(403);
    }
    for (const r of ['SUPERVISOR', 'AUDITOR']) {
      role(r);
      await get('reports/operations').expect(200);
    }
  });
  it('rejects unexpected or ambiguous filters', async () => {
    role('AUDITOR');
    for (const q of ['from=2026-01-01', 'from=2026-01-01T00:00:00', 'actorId=1', 'x=1'])
      await get('audit/events?' + q).expect(400);
    await get('notifications?unread=false').expect(400);
  });
  it('validates the reporting period', () => {
    const now = new Date('2026-12-27T00:00:00Z');
    expect(period({}, now).from.toISOString()).toBe('2026-11-27T00:00:00.000Z');
    expect(() => period({ from: '2027-01-01T00:00:00Z' }, now)).toThrow();
    expect(() => period({ from: '2024-01-01T00:00:00Z' }, now)).toThrow();
  });
});

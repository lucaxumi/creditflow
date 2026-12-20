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
import { DocumentService } from '../src/modules/documents/document.service';
import { MAX_FILE_BYTES } from '../src/modules/documents/document-validation';

const secret = 'ab'.repeat(32),
  id = randomUUID(),
  familyId = randomUUID(),
  appId = randomUUID(),
  requirementId = randomUUID(),
  documentId = randomUUID();
const token = makeAccessToken(secret, id, familyId),
  path = '/api/v1/applications/' + appId;
const file = Buffer.from('%PDF-1.4\n%%EOF\n');
describe('Phase 5C.2 HTTP multipart and role boundaries', () => {
  let app: INestApplication;
  const identity = { principal: jest.fn() };
  const documents = {
    upload: jest.fn().mockResolvedValue({}),
    checklist: jest.fn().mockResolvedValue({}),
    history: jest.fn().mockResolvedValue({}),
    download: jest.fn().mockResolvedValue({
      metadata: { documentId, versionNo: 1, mimeType: 'application/pdf' },
      bytes: file,
    }),
  };
  const applications = { submit: jest.fn().mockResolvedValue({}) };
  const role = (role: string) =>
    identity.principal.mockResolvedValue({
      id,
      familyId,
      role,
      active: true,
      email: 'demo@example.test',
    });
  const post = (url: string) =>
    request(app.getHttpServer())
      .post(url)
      .set('Authorization', 'Bearer ' + token);
  const get = (url: string) =>
    request(app.getHttpServer())
      .get(url)
      .set('Authorization', 'Bearer ' + token);
  const uploadPath = path + '/requirements/' + requirementId + '/document';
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
      .overrideProvider(DocumentService)
      .useValue(documents)
      .overrideProvider(ApplicationService)
      .useValue(applications)
      .compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());
  it('rejects anonymous and unrelated staff before multipart processing', async () => {
    await request(app.getHttpServer())
      .post(uploadPath + '?version=0')
      .attach('file', file, 'demo.pdf')
      .expect(401);
    for (const r of ['ADMIN', 'ANALYST', 'SUPERVISOR', 'AUDITOR']) {
      role(r);
      await post(uploadPath + '?version=0')
        .attach('file', file, 'demo.pdf')
        .expect(403);
      await get(path + '/documents').expect(403);
    }
    expect(documents.upload).not.toHaveBeenCalled();
  });
  it('accepts one multipart file and version, rejects extra fields or malformed version', async () => {
    role('CLIENT');
    await post(uploadPath + '?version=bad')
      .attach('file', file, 'demo.pdf')
      .expect(400);
    await post(uploadPath + '?version=0')
      .field('unsafe', '1')
      .attach('file', file, 'demo.pdf')
      .expect(400);
    await post(uploadPath + '?version=0')
      .attach('unexpected', file, 'demo.pdf')
      .expect(400);
    await post(uploadPath + '?version=0')
      .attach('file', Buffer.alloc(MAX_FILE_BYTES + 2), 'demo.pdf')
      .expect(413);
    expect(documents.upload).not.toHaveBeenCalled();
    await post(uploadPath + '?version=0')
      .attach('file', file, 'demo.pdf')
      .expect(201);
    expect(documents.upload).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      appId,
      requirementId,
      '0',
      expect.objectContaining({ buffer: file, mimetype: 'application/pdf' }),
      expect.any(String),
    );
  });
  it('always returns binary as an attachment with no caching or content sniffing', async () => {
    role('ADVISOR');
    const res = await get(path + '/documents/' + documentId + '/versions/1/content')
      .expect(200)
      .expect('Cache-Control', 'no-store')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('Content-Type', 'application/octet-stream');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="document-' + documentId + '-v1.pdf"',
    );
    expect(res.body).toEqual(file);
  });
  it('requires version and idempotency key, rejects injected status', async () => {
    role('CLIENT');
    const body = { version: 1, requestKey: randomUUID() };
    await post(path + '/submit')
      .send({ ...body, status: 'APROBADA' })
      .expect(400);
    await post(path + '/submit')
      .send({ ...body, requestKey: 'wrong' })
      .expect(400);
    await post(path + '/submit')
      .send({ ...body, version: -1 })
      .expect(400);
    expect(applications.submit).not.toHaveBeenCalled();
    await post(path + '/submit')
      .send(body)
      .expect(200);
    expect(applications.submit).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      appId,
      expect.objectContaining(body),
      expect.any(String),
    );
  });
});

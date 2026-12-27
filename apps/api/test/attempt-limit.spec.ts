import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { APP_CONFIG } from '../src/config/environment';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/infrastructure/persistence/prisma.service';
import { AttemptLimiter } from '../src/modules/identity/attempt-limiter';
import { IdentityService } from '../src/modules/identity/identity.service';

describe('Attempt limiter behind the proxy', () => {
  it('trusts exactly one proxy hop', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({
        jwtSecret: 'ab'.repeat(32),
        authOrigins: ['http://127.0.0.1:8080'],
        localHttp: true,
        databaseUrl: 'postgresql://demo:demo@localhost/demo',
        nodeEnv: 'test',
        host: '127.0.0.1',
        port: 3000,
      })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();
    const app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    app.use('/ip', (req: { ip: string }, res: { end: (s: string) => void }) => res.end(req.ip));
    await app.init();
    const res = await request(app.getHttpServer())
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.9, 198.51.100.7');
    // Only the address added by the nearest proxy counts.
    expect(res.text).toBe('198.51.100.7');
    await app.close();
  });

  it('does not count successful internal account creation', async () => {
    const user = { id: 'u', email: 'a@example.test', role: 'ANALYST', is_active: true };
    const db = { $transaction: jest.fn().mockResolvedValue(user) };
    const service = new IdentityService(db as never, new AttemptLimiter(), {} as never);
    const create = () =>
      service.createInternal(
        { id: 'admin' } as never,
        { email: user.email, password: 'Synthetic-password-1', role: 'ANALYST' },
        'c',
      );
    for (let i = 0; i < 7; i++) await create();
    db.$transaction.mockRejectedValue(new Error('boom'));
    for (let i = 0; i < 5; i++) await expect(create()).rejects.toThrow('boom');
    await expect(create()).rejects.toThrow('Too many attempts');
  }, 30000);
});

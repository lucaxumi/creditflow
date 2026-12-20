import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { passwordHash } from '../modules/identity/credentials';

// Owner-only, offline operation. No default admin password or public endpoint.
async function run() {
  const url = process.env.DATABASE_URL;
  const email = process.env.BOOTSTRAP_EMAIL?.trim().toLowerCase() ?? '';
  const password = process.env.BOOTSTRAP_PASSWORD ?? '';
  if (
    !url ||
    !/^[^@\s]+@[^@\s]+\.(test|example)$/.test(email) ||
    email.length > 254 ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new Error('Missing or invalid bootstrap configuration');
  }
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1 }) });
  try {
    const encoded = await passwordHash(password);
    await db.$transaction(async (tx) => {
      // Serializes bootstrap against another attempt and any concurrent user insertion.
      await tx.$executeRaw`LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE`;
      if (
        await tx.users.count({
          where: {
            role: 'ADMIN',
            NOT: {
              id: '10000000-0000-4000-8000-000000000001',
              email: 'catalog-admin@creditflow.invalid',
              is_active: false,
              password_hash: 'DISABLED_SYNTHETIC_FIXTURE',
            },
          },
        })
      )
        throw new Error('Administrator already exists');
      const user = await tx.users.create({
        data: { email, password_hash: encoded, role: 'ADMIN' },
        select: { id: true },
      });
      await tx.auditEvents.createMany({
        data: [
          {
            actor_id: user.id,
            entity_type: 'USER',
            entity_id: user.id,
            correlation_id: randomUUID(),
            action: 'ADMIN_BOOTSTRAPPED',
          },
        ],
      });
    });
    console.log('Initial demo administrator created.');
  } finally {
    await db.$disconnect();
  }
}

void run().catch(() => {
  console.error(
    'Administrator not created. Check owner connection, demo credentials and whether one exists.',
  );
  process.exitCode = 1;
});

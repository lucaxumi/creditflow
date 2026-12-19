import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../config/environment';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    // One client per Nest process. Lazy connection lets liveness remain
    // available even when PostgreSQL is temporarily down.
    const adapter = new PrismaPg({
      connectionString: config.databaseUrl,
      max: 5,
      connectionTimeoutMillis: 3000,
      query_timeout: 5000,
    });
    super({ adapter, log: [] });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

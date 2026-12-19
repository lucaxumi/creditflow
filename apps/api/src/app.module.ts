import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { IdentityModule } from './modules/identity/identity.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [ConfigModule, HealthModule, IdentityModule],
})
export class AppModule {}

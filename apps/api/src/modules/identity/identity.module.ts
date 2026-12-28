import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '../../config/config.module';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { AccessGuard } from './access.guard';
import { AttemptLimiter } from './attempt-limiter';
import { AccountsController, IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';
import { PasswordResetService } from './password-reset.service';

@Module({
  imports: [ConfigModule, PersistenceModule],
  controllers: [IdentityController, AccountsController],
  providers: [
    IdentityService,
    PasswordResetService,
    AttemptLimiter,
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class IdentityModule {}

import { Module } from '@nestjs/common';
import { ConfigModule } from '../../config/config.module';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { NotificationWorker } from './notification.worker';

@Module({
  imports: [ConfigModule, PersistenceModule],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationWorker],
})
export class NotificationModule {}

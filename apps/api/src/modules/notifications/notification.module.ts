import { Module } from '@nestjs/common';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

@Module({
  imports: [PersistenceModule],
  controllers: [NotificationController],
  providers: [NotificationService],
})
export class NotificationModule {}

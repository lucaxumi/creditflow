import { Module } from '@nestjs/common';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';

@Module({
  imports: [PersistenceModule],
  controllers: [ReportController],
  providers: [ReportService],
})
export class ReportModule {}

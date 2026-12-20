import { Module } from '@nestjs/common';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';

@Module({
  imports: [PersistenceModule],
  controllers: [CatalogController],
  providers: [CatalogService],
})
export class CatalogModule {}

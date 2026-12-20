import { Module } from '@nestjs/common';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { ReviewController } from './review.controller';
import { ReviewService } from './review.service';

@Module({
  imports: [PersistenceModule],
  controllers: [ReviewController],
  providers: [ReviewService],
})
export class ReviewModule {}

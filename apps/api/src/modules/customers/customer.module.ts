import { Module } from '@nestjs/common';
import { PersistenceModule } from '../../infrastructure/persistence/persistence.module';
import { CustomerController, CustomerAssignmentController } from './customer.controller';
import { CustomerService } from './customer.service';

@Module({
  imports: [PersistenceModule],
  controllers: [CustomerController, CustomerAssignmentController],
  providers: [CustomerService],
})
export class CustomerModule {}

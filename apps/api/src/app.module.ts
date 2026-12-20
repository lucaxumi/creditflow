import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { IdentityModule } from './modules/identity/identity.module';
import { CustomerModule } from './modules/customers/customer.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { HealthModule } from './modules/health/health.module';
import { ApplicationModule } from './modules/applications/application.module';

@Module({
  imports: [
    ConfigModule,
    HealthModule,
    IdentityModule,
    CustomerModule,
    CatalogModule,
    ApplicationModule,
  ],
})
export class AppModule {}

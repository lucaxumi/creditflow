import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { IdentityModule } from './modules/identity/identity.module';
import { CustomerModule } from './modules/customers/customer.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { HealthModule } from './modules/health/health.module';
import { ApplicationModule } from './modules/applications/application.module';
import { DocumentModule } from './modules/documents/document.module';
import { ReviewModule } from './modules/reviews/review.module';
import { NotificationModule } from './modules/notifications/notification.module';
import { ReportModule } from './modules/reports/report.module';

@Module({
  imports: [
    ConfigModule,
    HealthModule,
    IdentityModule,
    CustomerModule,
    CatalogModule,
    ApplicationModule,
    DocumentModule,
    ReviewModule,
    NotificationModule,
    ReportModule,
  ],
})
export class AppModule {}

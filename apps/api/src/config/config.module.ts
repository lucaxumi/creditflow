import { Module } from '@nestjs/common';
import { APP_CONFIG, readEnvironment } from './environment';

@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => readEnvironment() }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}

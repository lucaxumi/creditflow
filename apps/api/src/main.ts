import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config/environment';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  // Avoid raw provider errors in startup logs (may carry connection details).
  const app = await NestFactory.create(AppModule, { abortOnError: false, logger: false });
  const config = app.get<AppConfig>(APP_CONFIG);
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  console.info(JSON.stringify({ event: 'api_started', port: config.port }));
}

void bootstrap().catch(() => {
  console.error(JSON.stringify({ event: 'startup_failed', message: 'Check local configuration' }));
  process.exitCode = 1;
});

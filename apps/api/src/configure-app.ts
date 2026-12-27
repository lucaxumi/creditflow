import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

export function configureApp(app: INestApplication): void {
  // Exactly one reverse proxy (Nginx). Without this every client shares its IP.
  (app as NestExpressApplication).set('trust proxy', 1);
  app.use(helmet());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    // Generate correlation IDs server-side rather than trusting arbitrary input.
    res.setHeader('X-Request-Id', randomUUID());
    next();
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  const spec = new DocumentBuilder()
    .setTitle('CreditFlow API')
    .setDescription(
      'Local synthetic-data demonstration. Health, identity, customer, credit catalog/simulation and application, document, submission and human review and independently confirmed decisions; synthetic data only. No real lending.',
    )
    .addBearerAuth()
    .setVersion('0.0.0')
    .build();
  const document = SwaggerModule.createDocument(app, spec);
  // Machine-readable OpenAPI, without an interactive browser UI or relaxed CSP.
  SwaggerModule.setup('api/docs', app, document, { ui: false, raw: ['json'] });
}

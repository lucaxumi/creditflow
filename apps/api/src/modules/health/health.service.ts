import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/persistence/prisma.service';
import type { LivenessDto, ReadinessDto } from './health.dto';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  live(): LivenessDto {
    return { status: 'ok', service: 'creditflow-api' };
  }

  async ready(): Promise<ReadinessDto> {
    try {
      // A fixed catalog probe confirms the connection and initial schema,
      // without granting the runtime user access to customer records.
      const rows = await this.prisma.$queryRaw<Array<{ migrated: boolean }>>`
        SELECT to_regclass('public.applications') IS NOT NULL AS migrated
      `;
      if (rows[0]?.migrated === true) {
        return { status: 'ready', database: 'ready' };
      }
    } catch {
      // SQL/connection details must never be exposed through health endpoints.
    }
    throw new ServiceUnavailableException({ status: 'unavailable', database: 'unavailable' });
  }
}

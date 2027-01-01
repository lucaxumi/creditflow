import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsUUID, Matches, ValidateIf } from 'class-validator';

const Optional = () => ValidateIf((_, value) => value !== undefined);
// An explicit zone avoids results that depend on the server clock settings.
const Instant = () =>
  applyDecorators(
    ApiPropertyOptional({ format: 'date-time' }),
    Optional(),
    IsISO8601({ strict: true }),
    Matches(/T.+(Z|[+-]\d{2}:\d{2})$/),
  );

export class PeriodQueryDto {
  @Instant() from?: string;
  @Instant() to?: string;
}

export class AuditQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @Optional() @IsUUID() after?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @Optional() @IsUUID() applicationId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @Optional() @IsUUID() actorId?: string;
  @ApiPropertyOptional() @Optional() @Matches(/^[A-Z_]{1,60}$/) action?: string;
}

export class OverdueQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @Optional() @IsUUID() after?: string;
}

export const STATUSES = [
  'BORRADOR',
  'ENVIADA',
  'EN_REVISION',
  'CORRECCION',
  'LISTA_DECISION',
  'APROBADA',
  'RECHAZADA',
  'CANCELADA',
] as const;

export class ExportQueryDto extends PeriodQueryDto {
  @ApiProperty({ enum: ['xlsx', 'pdf'] }) @IsIn(['xlsx', 'pdf']) format!: 'xlsx' | 'pdf';
  @ApiPropertyOptional({ enum: STATUSES })
  @Optional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];
}

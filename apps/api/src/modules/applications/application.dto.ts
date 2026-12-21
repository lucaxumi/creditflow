import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { CursorDto } from '../customers/customer.dto';
import { MAX_MONTHS, MONEY_PATTERN } from '../catalog/catalog.dto';
import { ApplicationStatus } from '../../generated/prisma/client';

const NON_NEGATIVE_MONEY = /^(0|[1-9][0-9]{0,17})$/;
const STATUSES = Object.values(ApplicationStatus);

export class CreditTermsDto {
  @ApiProperty({ type: String, example: '1000000' })
  @IsString()
  @Matches(MONEY_PATTERN)
  amount!: string;
  @ApiProperty({ minimum: 1, maximum: MAX_MONTHS })
  @IsInt()
  @Min(1)
  @Max(MAX_MONTHS)
  termMonths!: number;
}

export class CreateApplicationDto extends CreditTermsDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() customerId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() productVersionId!: string;
  @ApiProperty({ format: 'uuid', description: 'Stable UUID for retries of this creation.' })
  @IsUUID()
  requestKey!: string;
}

export class VersionDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class EditTermsDto extends CreditTermsDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  version!: number;
}

export class CaptureFinanceDto extends VersionDto {
  @ApiProperty({ type: String, example: '2000000' })
  @IsString()
  @Matches(NON_NEGATIVE_MONEY)
  monthlyIncome!: string;
  @ApiProperty({ type: String, example: '1000000' })
  @IsString()
  @Matches(NON_NEGATIVE_MONEY)
  essentialExpenses!: string;
  @ApiProperty({ type: String, example: '300000' })
  @IsString()
  @Matches(NON_NEGATIVE_MONEY)
  existingInstallments!: string;
}

export class SubmitApplicationDto extends VersionDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() requestKey!: string;
}

export class CancelApplicationDto extends VersionDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() requestKey!: string;
  @ApiProperty({ enum: [true] }) @Equals(true) confirmed!: true;
}

export class ApplicationQueryDto extends CursorDto {
  @ApiPropertyOptional({ enum: STATUSES })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(STATUSES)
  status?: ApplicationStatus;
}

export class ApplicationReceiptDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: STATUSES }) status!: ApplicationStatus;
  @ApiProperty() version!: number;
}

export class FinanceDto {
  @ApiProperty() monthlyIncome!: string;
  @ApiProperty() essentialExpenses!: string;
  @ApiProperty() existingInstallments!: string;
}

export class ChecklistItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() label!: string;
  @ApiProperty() required!: boolean;
}

export class ApplicationDto extends ApplicationReceiptDto {
  @ApiProperty() customerId!: string;
  @ApiProperty() productVersionId!: string;
  @ApiProperty() productVersion!: number;
  @ApiProperty() annualEffectiveRate!: string;
  @ApiProperty() revisionNo!: number;
  @ApiProperty() amount!: string;
  @ApiProperty() termMonths!: number;
  @ApiProperty({ type: FinanceDto, nullable: true }) finance!: FinanceDto | null;
  @ApiProperty({ type: [ChecklistItemDto] }) requirements!: ChecklistItemDto[];
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) submittedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

export class ApplicationPageDto {
  @ApiProperty({ type: [ApplicationReceiptDto] }) items!: ApplicationReceiptDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class HistoryItemDto {
  @ApiProperty() command!: string;
  @ApiProperty({ enum: STATUSES, nullable: true }) from!: ApplicationStatus | null;
  @ApiProperty({ enum: STATUSES }) to!: ApplicationStatus;
  @ApiProperty() version!: number;
  @ApiProperty() revisionNo!: number;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty() occurredAt!: Date;
}

export class HistoryQueryDto {
  @ApiPropertyOptional({ type: String, pattern: '^(0|[1-9][0-9]{0,9})$' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(0|[1-9][0-9]{0,9})$/)
  after?: string;
}

export class HistoryPageDto {
  @ApiProperty({ type: [HistoryItemDto] }) items!: HistoryItemDto[];
  @ApiProperty({ type: Number, nullable: true }) nextAfterVersion!: number | null;
}

export class FinalDecisionPublicDto extends ApplicationReceiptDto {
  @ApiProperty() revisionNo!: number;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) outcome!: 'APPROVE' | 'REJECT';
  @ApiProperty() reason!: string;
  @ApiProperty() confirmedAt!: Date;
}

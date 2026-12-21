import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ApplicationReceiptDto,
  FinalDecisionPublicDto,
  SubmitApplicationDto,
  VersionDto,
} from '../applications/application.dto';
import { CursorDto } from '../customers/customer.dto';

export class AssignmentCommandDto extends SubmitApplicationDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() analystId!: string;
}
export class CorrectionCommandDto extends SubmitApplicationDto {
  @ApiProperty({ maxLength: 1000 }) @IsString() @Matches(/\S/) @MaxLength(1000) reason!: string;
}
export class RecommendationCommandDto extends CorrectionCommandDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  recommendation!: 'APPROVE' | 'REJECT';
}
export class DocumentReviewDto extends VersionDto {
  @ApiProperty({ minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  documentVersionNo!: number;
  @ApiProperty({ enum: ['VALID', 'OBSERVED', 'PENDING'] })
  @IsIn(['VALID', 'OBSERVED', 'PENDING'])
  status!: 'VALID' | 'OBSERVED' | 'PENDING';
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((o: DocumentReviewDto, value) => o.status === 'OBSERVED' || value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  reason?: string;
}
export class ReviewQueueQueryDto extends CursorDto {
  @ApiPropertyOptional({ enum: ['ENVIADA', 'EN_REVISION', 'LISTA_DECISION'] })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['ENVIADA', 'EN_REVISION', 'LISTA_DECISION'])
  status?: 'ENVIADA' | 'EN_REVISION' | 'LISTA_DECISION';
}
export class AssignmentDto {
  @ApiProperty() id!: string;
  @ApiProperty() analystId!: string;
  @ApiProperty() assignedBy!: string;
  @ApiProperty() assignedAt!: Date;
  @ApiProperty() dueAt!: Date;
  @ApiProperty() revisionNo!: number;
}
export class ReviewQueueItemDto extends ApplicationReceiptDto {
  @ApiProperty() revisionNo!: number;
  @ApiProperty({ type: AssignmentDto, nullable: true }) assignment!: AssignmentDto | null;
}
export class ReviewQueuePageDto {
  @ApiProperty({ type: [ReviewQueueItemDto] }) items!: ReviewQueueItemDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
export class AnalystDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
}
export class AnalystPageDto {
  @ApiProperty({ type: [AnalystDto] }) items!: AnalystDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
export class ReviewEvidenceDto {
  @ApiProperty() validationNo!: number;
  @ApiProperty({ enum: ['VALID', 'OBSERVED', 'PENDING'] }) status!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty() validatedAt!: Date;
}
export class ReviewDocumentDto {
  @ApiProperty() requirementId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() label!: string;
  @ApiProperty() required!: boolean;
  @ApiProperty({ type: String, nullable: true }) documentId!: string | null;
  @ApiProperty({ type: Number, nullable: true }) documentVersionNo!: number | null;
  @ApiProperty({ type: String, nullable: true }) displayName!: string | null;
  @ApiProperty({ enum: ['VALID', 'OBSERVED', 'PENDING'] }) status!: string;
  @ApiProperty({ type: ReviewEvidenceDto, nullable: true }) latest!: ReviewEvidenceDto | null;
}
export class IndicatorsDto {
  @ApiProperty() currency!: string;
  @ApiProperty() ruleVersion!: number;
  @ApiProperty() formulaVersion!: string;
  @ApiProperty() amount!: string;
  @ApiProperty() termMonths!: number;
  @ApiProperty() annualEffectiveRate!: string;
  @ApiProperty() monthlyEffectiveRate!: string;
  @ApiProperty() monthlyIncome!: string;
  @ApiProperty() essentialExpenses!: string;
  @ApiProperty() existingInstallments!: string;
  @ApiProperty() newInstallment!: string;
  @ApiProperty() lastPayment!: string;
  @ApiProperty() availableBefore!: string;
  @ApiProperty() availableAfter!: string;
  @ApiProperty({ type: String, nullable: true }) debtRatioPct!: string | null;
  @ApiProperty({ type: String, nullable: true }) debtRatioAlertPct!: string | null;
  @ApiProperty({ type: [String] }) alerts!: string[];
  @ApiProperty() notice!: string;
}
export class RecommendationDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) recommendation!: string;
  @ApiProperty() reason!: string;
  @ApiProperty() createdAt!: Date;
}
export class ReviewDetailDto extends ReviewQueueItemDto {
  @ApiProperty() productVersionId!: string;
  @ApiProperty({ type: [ReviewDocumentDto] }) checklist!: ReviewDocumentDto[];
  @ApiProperty({ type: IndicatorsDto }) indicators!: IndicatorsDto;
  @ApiProperty({ type: RecommendationDto, nullable: true })
  recommendation!: RecommendationDto | null;
}
export class ValidationReceiptDto extends ApplicationReceiptDto {
  @ApiProperty({ type: ReviewEvidenceDto }) validation!: ReviewEvidenceDto;
}

export class DecisionCommandDto extends CorrectionCommandDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() evaluationId!: string;
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  outcome!: 'APPROVE' | 'REJECT';
  @ApiProperty({ enum: [true] }) @Equals(true) confirmed!: true;
}
export class FinalDecisionDto extends FinalDecisionPublicDto {
  @ApiProperty() decisionId!: string;
  @ApiProperty() supervisorId!: string;
  @ApiProperty() evaluationId!: string;
}

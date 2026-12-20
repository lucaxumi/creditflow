import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const MONEY_PATTERN = /^[1-9][0-9]{0,17}$/;
export const RATE_PATTERN = /^(0|[1-9][0-9]?)(\.[0-9]{1,10})?$/;
export const MAX_MONTHS = 360;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{0,39}$/;

export class RequirementDto {
  @ApiProperty({ example: 'DEMO-PROOF' })
  @Transform(trim)
  @IsString()
  @Matches(CODE_PATTERN)
  code!: string;
  @ApiProperty({ example: 'Soporte ficticio' })
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  label!: string;
  @ApiProperty() @IsBoolean() required!: boolean;
}

export class PublishVersionDto {
  @ApiProperty({ type: String, example: '500000' })
  @IsString()
  @Matches(MONEY_PATTERN)
  minAmount!: string;
  @ApiProperty({ type: String, example: '20000000' })
  @IsString()
  @Matches(MONEY_PATTERN)
  maxAmount!: string;
  @ApiProperty({ minimum: 1, maximum: MAX_MONTHS })
  @IsInt()
  @Min(1)
  @Max(MAX_MONTHS)
  minTermMonths!: number;
  @ApiProperty({ minimum: 1, maximum: MAX_MONTHS })
  @IsInt()
  @Min(1)
  @Max(MAX_MONTHS)
  maxTermMonths!: number;
  @ApiProperty({
    type: String,
    example: '0.18',
    description: 'Effective annual rate as decimal fraction (0.18 = 18% EA).',
  })
  @IsString()
  @Matches(RATE_PATTERN)
  annualEffectiveRate!: string;
  @ApiProperty({ type: [RequirementDto], minItems: 1, maxItems: 20 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => RequirementDto)
  requirements!: RequirementDto[];
}

export class CreateProductDto extends PublishVersionDto {
  @ApiProperty({ example: 'DEMO-RURAL' })
  @Transform(trim)
  @IsString()
  @Matches(CODE_PATTERN)
  code!: string;
  @ApiProperty({ example: 'Crédito ficticio rural' })
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  name!: string;
}

export class ProductVersionDto {
  @ApiProperty() id!: string;
  @ApiProperty() productId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String }) minAmount!: string;
  @ApiProperty({ type: String }) maxAmount!: string;
  @ApiProperty() minTermMonths!: number;
  @ApiProperty() maxTermMonths!: number;
  @ApiProperty({ type: String }) annualEffectiveRate!: string;
  @ApiProperty() ruleVersion!: number;
  @ApiProperty() formulaVersion!: string;
  @ApiProperty() publishedAt!: Date;
  @ApiProperty({ type: [RequirementDto] }) requirements!: RequirementDto[];
}

export class ProductPageDto {
  @ApiProperty({ type: [ProductVersionDto] }) items!: ProductVersionDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
export class VersionHistoryDto {
  @ApiProperty({ type: [ProductVersionDto] }) items!: ProductVersionDto[];
  @ApiPropertyOptional({ type: Number, nullable: true }) nextBeforeVersion!: number | null;
}

export class SimulateDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() productVersionId!: string;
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

export class AmortizationRowDto {
  @ApiProperty() month!: number;
  @ApiProperty({ type: String }) openingBalance!: string;
  @ApiProperty({ type: String }) payment!: string;
  @ApiProperty({ type: String }) interest!: string;
  @ApiProperty({ type: String }) principal!: string;
  @ApiProperty({ type: String }) closingBalance!: string;
}

export class SimulationDto {
  @ApiProperty({ enum: ['COP'] }) currency!: 'COP';
  @ApiProperty() productVersionId!: string;
  @ApiProperty() version!: number;
  @ApiProperty() formulaVersion!: string;
  @ApiProperty({ type: String }) amount!: string;
  @ApiProperty() termMonths!: number;
  @ApiProperty({ type: String }) annualEffectiveRate!: string;
  @ApiProperty({ type: String }) monthlyEffectiveRate!: string;
  @ApiProperty({ type: String }) regularPayment!: string;
  @ApiProperty({ type: String }) lastPayment!: string;
  @ApiProperty({ type: String }) totalInterest!: string;
  @ApiProperty({ type: String }) totalPaid!: string;
  @ApiProperty({ type: [AmortizationRowDto] }) schedule!: AmortizationRowDto[];
  @ApiProperty() notice!: string;
}

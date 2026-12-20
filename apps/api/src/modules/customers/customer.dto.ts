import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, IsUUID, Length, Matches, ValidateIf } from 'class-validator';

export const CATEGORIES = ['URBAN', 'RURAL', 'COMMERCIAL'] as const;
export type Category = (typeof CATEGORIES)[number];

const tidy = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCustomerDto {
  @ApiProperty({ example: 'DEMO-CUSTOMER-001' })
  @Transform(tidy)
  @IsString()
  @Matches(/^DEMO-[A-Z0-9-]{1,35}$/)
  fictionalIdentifier!: string;

  @ApiProperty({ example: 'Persona ficticia A' })
  @Transform(tidy)
  @IsString()
  @Length(1, 160)
  displayName!: string;

  @ApiProperty({ enum: CATEGORIES })
  @IsIn(CATEGORIES)
  category!: Category;
}

export class ProvisionCustomerDto extends CreateCustomerDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  advisorId!: string;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @Transform(tidy)
  @IsString()
  @Length(1, 160)
  displayName?: string;

  @ApiPropertyOptional({ enum: CATEGORIES })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(CATEGORIES)
  category?: Category;
}

export class AssignAdvisorDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  advisorId!: string;
}

export class CursorDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  after?: string;
}

export class CustomerDto {
  @ApiProperty() id!: string;
  @ApiProperty() fictionalIdentifier!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ enum: CATEGORIES }) category!: Category;
}

export class CustomerPageDto {
  @ApiProperty({ type: [CustomerDto] }) items!: CustomerDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class DirectoryEntryDto {
  @ApiProperty() id!: string;
  @ApiProperty() fictionalIdentifier!: string;
  @ApiProperty({ type: String, nullable: true }) advisorId!: string | null;
}
export class DirectoryPageDto {
  @ApiProperty({ type: [DirectoryEntryDto] }) items!: DirectoryEntryDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}
export class AssignmentDto {
  @ApiProperty() id!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() advisorId!: string;
  @ApiProperty() assignedAt!: Date;
}

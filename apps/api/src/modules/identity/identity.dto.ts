import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';

export const INTERNAL_ROLES = ['ADVISOR', 'ANALYST', 'SUPERVISOR', 'AUDITOR'] as const;
export type InternalRole = (typeof INTERNAL_ROLES)[number];
export type AccountRole = InternalRole | 'CLIENT' | 'ADMIN';

export class CredentialsDto {
  @ApiProperty({ example: 'cliente@example.test' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @Matches(/\.(test|example)$/)
  @Length(3, 254)
  email!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(12, 128)
  password!: string;
}

export class CreateAccountDto extends CredentialsDto {
  @ApiProperty({ enum: INTERNAL_ROLES })
  @IsIn(INTERNAL_ROLES)
  role!: InternalRole;
}

export class UpdateAccountDto {
  @ApiPropertyOptional({ enum: INTERNAL_ROLES })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(INTERNAL_ROLES)
  role?: InternalRole;

  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}

export class AccountDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ['CLIENT', ...INTERNAL_ROLES, 'ADMIN'] }) role!: AccountRole;
  @ApiProperty() active!: boolean;
}

export class AccountListQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  after?: string;
}

export class AccountPageDto {
  @ApiProperty({ type: [AccountDto] }) items!: AccountDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class SessionDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty({ example: 600 }) expiresIn!: number;
  @ApiProperty({ type: AccountDto }) user!: AccountDto;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'cliente@example.test' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @Matches(/\.(test|example)$/)
  @Length(3, 254)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ writeOnly: true })
  @IsString()
  @Matches(/^[0-9a-f]{64}$/)
  token!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(12, 128)
  password!: string;
}

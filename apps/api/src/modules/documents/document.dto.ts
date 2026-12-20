import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, Matches, ValidateIf } from 'class-validator';

export class UploadQueryDto {
  @ApiProperty({ type: String, pattern: '^(0|[1-9][0-9]{0,9})$' })
  @IsString()
  @Matches(/^(0|[1-9][0-9]{0,9})$/)
  version!: string;
}

export class VersionHistoryQueryDto {
  @ApiPropertyOptional({ type: String, pattern: '^(0|[1-9][0-9]{0,9})$' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(0|[1-9][0-9]{0,9})$/)
  after?: string;
}

export class DocumentMetadataDto {
  @ApiProperty() documentId!: string;
  @ApiProperty() versionNo!: number;
  @ApiProperty({ enum: ['application/pdf', 'image/jpeg', 'image/png'] }) mimeType!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty() sha256!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() uploadedAt!: Date;
}

export class UploadReceiptDto {
  @ApiProperty() applicationVersion!: number;
  @ApiProperty() revisionNo!: number;
  @ApiProperty({ type: DocumentMetadataDto }) document!: DocumentMetadataDto;
}

export class ChecklistDocumentDto {
  @ApiProperty() requirementId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() label!: string;
  @ApiProperty() required!: boolean;
  @ApiProperty({ type: DocumentMetadataDto, nullable: true }) current!: DocumentMetadataDto | null;
}

export class DocumentChecklistDto {
  @ApiProperty() applicationVersion!: number;
  @ApiProperty() revisionNo!: number;
  @ApiProperty({ type: [ChecklistDocumentDto] }) items!: ChecklistDocumentDto[];
}

export class DocumentHistoryDto {
  @ApiProperty({ type: [DocumentMetadataDto] }) items!: DocumentMetadataDto[];
  @ApiProperty({ type: Number, nullable: true }) nextAfterVersion!: number | null;
}

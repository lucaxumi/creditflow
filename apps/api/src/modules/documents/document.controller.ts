import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles, type IdentityRequest } from '../identity/access.guard';
import { actorOf, correlationOf } from '../shared/authorized-transaction';
import { DocumentService } from './document.service';
import {
  DocumentChecklistDto,
  DocumentHistoryDto,
  UploadQueryDto,
  UploadReceiptDto,
  VersionHistoryQueryDto,
} from './document.dto';
import { MAX_FILE_BYTES } from './document-validation';

@ApiTags('Private credit documents')
@ApiBearerAuth()
@Controller('applications/:id')
export class DocumentController {
  constructor(private readonly documents: DocumentService) {}

  @Roles('CLIENT', 'ADVISOR')
  @Post('requirements/:requirementId/document')
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ type: UploadReceiptDto })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_BYTES + 1, files: 1, fields: 0, parts: 2, fieldNameSize: 30 },
    }),
  )
  upload(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('requirementId', ParseUUIDPipe) requirementId: string,
    @Query() query: UploadQueryDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.documents.upload(
      actorOf(req),
      id,
      requirementId,
      query.version,
      file,
      correlationOf(res),
    );
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get('documents')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentChecklistDto })
  checklist(@Req() req: IdentityRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.checklist(actorOf(req), id);
  }

  @Roles('CLIENT', 'ADVISOR')
  @Get('documents/:documentId/versions')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DocumentHistoryDto })
  history(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Query() query: VersionHistoryQueryDto,
  ) {
    return this.documents.history(actorOf(req), id, documentId, query.after);
  }

  @Roles('CLIENT', 'ADVISOR', 'ANALYST')
  @Get('documents/:documentId/versions/:version/content')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async download(
    @Req() req: IdentityRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Param('version') version: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { metadata, bytes } = await this.documents.download(
      actorOf(req),
      id,
      documentId,
      version,
      correlationOf(res),
    );
    const extension =
      metadata.mimeType === 'application/pdf'
        ? 'pdf'
        : metadata.mimeType === 'image/png'
          ? 'png'
          : 'jpg';
    return new StreamableFile(bytes, {
      type: 'application/octet-stream',
      disposition: `attachment; filename="document-${metadata.documentId}-v${metadata.versionNo}.${extension}"`,
      length: bytes.length,
    });
  }
}

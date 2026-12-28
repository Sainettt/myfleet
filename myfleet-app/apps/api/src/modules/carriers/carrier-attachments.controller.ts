import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';

import {
  UpdateAttachmentExpirySchema,
  UploadCarrierAttachmentSchema,
  UuidSchema,
  type CarrierAttachmentDto,
  type UpdateAttachmentExpiryDto,
  type UploadCarrierAttachmentDto,
} from '@myfleet/shared';

import {
  sendAttachment,
  type UploadedFile as AttachmentFile,
} from '../../common/attachments';
import { Audit } from '../../common/audit';
import {
  CarrierOwns,
  CarrierOwnershipGuard,
  OpiekunOwns,
  OpiekunOwnershipGuard,
} from '../../common/guards';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { clientIp } from '../../common/utils/client-ip';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CarrierAttachmentsService } from './carrier-attachments.service';
import {
  ATTACHMENT_FILE_FIELD,
  SINGLE_FILE_MULTIPART_OPTIONS,
} from './carrier-attachments.constants';
import { LiveTopic } from '../live/live-topic.decorator';

/**
 * Standalone carrier-document endpoints.
 *
 * Mounted at `carriers/:id/attachments`. Gates (global
 * `PermissionsGuard`; mirrored per route in the generated fixture
 * `common/authz/__fixtures__/endpoint-permissions.snapshot.json`):
 * `carrier_documents.read` (list, download), `.add` (upload) and `.delete`
 * (delete) — by role held by admin and opiekun; `.delete` is admin and the
 * carrier's opiekun (reverting 2026-11-04 when
 * it was admin-only), the opiekun scoped by `@OpiekunOwns` below — plus one
 * admin-ONLY right: `.edit_expiry` (PATCH expiry of an already uploaded file). Since
 * B6 (first real case) an admin can grant `.read` / `.add` —
 * never `.delete`, never `.edit_expiry` — to ONE przewoznik
 * (`User.extraPermissions`, `GRANTABLE_EXTRA`). A przewoznik's upload is
 * stored `pending`.
 *
 * Scope is the two ownership guards, because neither service has a role
 * branch — the guards ARE the scope. The carrier `:id` is a route param on
 * every endpoint, including the multipart upload, so both work without
 * reading the body (guards run before the multer interceptor):
 *  - `OpiekunOwnershipGuard` (`@OpiekunOwns('id','param','carrierId')`) — an
 *    opiekun only on carriers where `opiekunId = user.sub`; every other role
 *    passes;
 *  - `CarrierOwnershipGuard` (`@CarrierOwns('id','param','carrierId')`) — a
 *    przewoznik only on his OWN carrier (`Carrier.userId = user.sub`), 403 on
 *    anyone else's; every other role passes. On DELETE it is defence in depth:
 *    `.delete` is not grantable to a przewoznik, so `PermissionsGuard` already
 *    answers 403.
 * `pracownik` holds no `carrier_documents.*` permission (claims-only role).
 */
@Controller('carriers/:id/attachments')
@UseGuards(OpiekunOwnershipGuard, CarrierOwnershipGuard)
export class CarrierAttachmentsController {
  private readonly logger = new Logger(CarrierAttachmentsController.name);

  constructor(private readonly attachments: CarrierAttachmentsService) {}

  @Post()
  @LiveTopic('carrier', 'document_verification')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('carrier_documents.add')
  @OpiekunOwns('id', 'param', 'carrierId')
  @CarrierOwns('id', 'param', 'carrierId')
  @UseInterceptors(FileInterceptor(ATTACHMENT_FILE_FIELD, SINGLE_FILE_MULTIPART_OPTIONS))
  @Audit({
    action: 'uploadCarrierAttachment',
    targetType: 'CarrierAttachment',
    targetKey: (_req, result) => (result as { id?: string }).id,
    // Multipart + S3 upload: do NOT hold a DB transaction across the network
    // I/O to MinIO. The service compensates a failed row insert by removing
    // the just-uploaded object.
    manualTransaction: true,
  })
  async upload(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(UuidSchema)) id: string,
    @Body() rawBody: Record<string, unknown>,
    @UploadedFile() file: AttachmentFile | undefined,
  ): Promise<CarrierAttachmentDto> {
    // `category` + `expiresAt` text parts; the expiry rule per category
    // (required / optional / none) is checked by the schema — 422 with
    // `DOCUMENT_EXPIRY_REQUIRED` / `DOCUMENT_EXPIRY_NOT_ALLOWED`.
    const input: UploadCarrierAttachmentDto = new ZodValidationPipe(
      UploadCarrierAttachmentSchema,
    ).transform(rawBody ?? {}, { type: 'body' });
    return this.attachments.upload(user, id, input, file);
  }

  /**
   * Admin changes the expiry of an existing company document.
   * `carrier_documents.edit_expiry` — admin ONLY; whoever may upload (opiekun, a granted przewoznik) sets a
   * date only together with a new file. The ownership decorators stay as
   * defence in depth (no-ops for admin). The rule of the row's category
   * decides what `expiresAt` may be (422 `DOCUMENT_EXPIRY_REQUIRED` /
   * `DOCUMENT_EXPIRY_NOT_ALLOWED`). Audited with before / after.
   */
  @Patch(':attachmentId')
  @LiveTopic('carrier', 'document_verification')
  @RequirePermission('carrier_documents.edit_expiry')
  @OpiekunOwns('id', 'param', 'carrierId')
  @CarrierOwns('id', 'param', 'carrierId')
  @Audit({
    action: 'updateCarrierAttachment',
    targetType: 'CarrierAttachment',
    targetKey: (req) => req.params?.attachmentId,
  })
  async updateExpiry(
    @Param('id', new ZodValidationPipe(UuidSchema)) id: string,
    @Param('attachmentId', new ZodValidationPipe(UuidSchema))
    attachmentId: string,
    @Body(new ZodValidationPipe(UpdateAttachmentExpirySchema))
    dto: UpdateAttachmentExpiryDto,
  ): Promise<CarrierAttachmentDto> {
    return this.attachments.updateExpiry(id, attachmentId, dto.expiresAt);
  }

  @Get()
  @RequirePermission('carrier_documents.read')
  @OpiekunOwns('id', 'param', 'carrierId')
  @CarrierOwns('id', 'param', 'carrierId')
  async list(
    @Param('id', new ZodValidationPipe(UuidSchema)) id: string,
  ): Promise<CarrierAttachmentDto[]> {
    return this.attachments.list(id);
  }

  @Get(':attachmentId/download')
  @RequirePermission('carrier_documents.read')
  @OpiekunOwns('id', 'param', 'carrierId')
  @CarrierOwns('id', 'param', 'carrierId')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(UuidSchema)) id: string,
    @Param('attachmentId', new ZodValidationPipe(UuidSchema))
    attachmentId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { object, fileName, mimeType, category } =
      await this.attachments.download(id, attachmentId);
    // Access trail for carrier documents (not an audit row — reads are not
    // audited). Ids + category only: the original filename can carry PII.
    this.logger.log({
      msg: 'attachment downloaded',
      entity: 'Carrier',
      entityId: id,
      attachmentId,
      category,
      userId: user.sub,
      role: user.role,
      ip: clientIp(req) ?? null,
    });
    sendAttachment(res, { object, fileName, mimeType });
  }

  @Delete(':attachmentId')
  @LiveTopic('carrier', 'document_verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('carrier_documents.delete')
  @OpiekunOwns('id', 'param', 'carrierId')
  @CarrierOwns('id', 'param', 'carrierId')
  @Audit({
    action: 'deleteCarrierAttachment',
    targetType: 'CarrierAttachment',
    targetKey: (req) => req.params?.attachmentId,
  })
  async delete(
    @Param('id', new ZodValidationPipe(UuidSchema)) id: string,
    @Param('attachmentId', new ZodValidationPipe(UuidSchema))
    attachmentId: string,
  ): Promise<void> {
    await this.attachments.delete(id, attachmentId);
  }
}

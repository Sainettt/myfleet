// `removeAttachmentIds` of `PATCH /vehicles|trailers|drivers/:id` — the
// capability check (introduced; since 2026-11-12 the right is held by admin and
// the carrier's opiekun).

import { ForbiddenException } from '@nestjs/common';

import {
  ATTACHMENT_REMOVE_FORBIDDEN,
  ATTACHMENT_REMOVE_FORBIDDEN_MESSAGE,
} from '@myfleet/shared';

import { can, type PermissionHolder } from '../authz/can';

/**
 * Removing files through a fleet form deletes documents, so a non-empty
 * `removeAttachmentIds` needs `carrier_documents.delete` — admin and the
 * carrier's opiekun — on
 * top of the route's `fleet.write`, exactly like the
 * `DELETE /<entity>/:id/attachments/:attachmentId` routes.
 *
 * A capability check (`can()`), not a scope one: the route's `@OpiekunOwns`
 * has already scoped the entity. The services run it FIRST in `update`,
 * before the entity and attachment lookups, any storage put and any DB
 * write — a refused request changes nothing and never reveals whether an id
 * exists. Fails closed without an actor. An empty or absent list (a form
 * that only adds new file parts) passes for every `fleet.write` holder.
 *
 * @throws ForbiddenException 403, `extensions.code` = `ATTACHMENT_REMOVE_FORBIDDEN`
 */
export function assertMayRemoveAttachments(
  removeIds: readonly string[] | undefined,
  actor: PermissionHolder | undefined,
): void {
  if (removeIds === undefined || removeIds.length === 0) return;
  if (actor !== undefined && can(actor, 'carrier_documents.delete')) return;
  throw new ForbiddenException({
    message: ATTACHMENT_REMOVE_FORBIDDEN_MESSAGE,
    extensions: { code: ATTACHMENT_REMOVE_FORBIDDEN },
  });
}

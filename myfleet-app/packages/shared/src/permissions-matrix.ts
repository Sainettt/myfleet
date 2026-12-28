// The permission matrix, rendered from the catalog as a markdown table.
//
// NOT exported from the package barrel: the descriptions are documentation,
// not runtime data, and must not ride along into the web / edge bundles.
// Consumers: `scripts/print-permission-matrix.ts`
// (`npm run -s authz:matrix -w @myfleet/shared`) and
// `tests/permissions.test.ts`.

import { LIDER_PERMISSIONS, PERMISSIONS, permissionsFor, type Permission } from './permissions';
import type { Role } from './schemas/auth';
import { RoleSchema } from './schemas/common';

/** «Covers» column — routes (no `api/v1` prefix) and service checks. */
export const PERMISSION_DESCRIPTIONS: Readonly<Record<Permission, string>> = {
  'claims.read':
    '`GET /claims`, `GET /claims/summary`, `GET /claims/:nrZgl` (scope: przewoznik — his own). opiekun sees no wnioski in any form',
  'claims.submit':
    '`POST /claims`, `POST /claims/preview`, `POST /claims/:nrZgl/reklamacja`; together with `claims.verify` — `POST /claims/:nrZgl/preview`',
  'claims.verify':
    "`PATCH /claims/:nrZgl`, `PATCH /claims/:nrZgl/verification`, `POST /claims/:nrZgl/recalc-limits` (+ `GET …/preview`), the approver's screenshot (`POST /claims/:nrZgl/authorization-confirmation`, download); together with `claims.submit` — `POST /claims/:nrZgl/preview`",
  'claims.verify_pending_authorization':
    'service: a repeated verification in `OCZEKUJE_NA_AUTORYZACJE` (otherwise 422 `CLAIM_VERIFY_ADMIN_ONLY`)',
  'dashboard.read': '`GET /diagnostics/dashboard`',
  'carriers.read':
    '`GET /carriers` (`?archived=true` — the archive), `GET /carriers/:id` (an archived carrier too — a read-only card)',
  'carriers.read_own':
    "`GET /carriers/me` — «Moja firma»: the caller's own carrier by session, a narrow DTO. przewoznik by role only, never granted per user",
  'carriers.write':
    '`POST /carriers`, `PATCH /carriers/:id`, `POST /carriers/:id/{deactivate,reactivate,reset-password}`; together with `fleet.write` (either of the two) — `GET /data-fill-mode`',
  'carriers.archive':
    '`POST /carriers/:id/archive`, `POST /carriers/:id/restore` — the archive of a carrier with its fleet (scope: opiekun — his own, `@OpiekunOwns`). Never granted per user',
  'carriers.delete':
    '`DELETE /carriers/:id` (same as `POST /carriers/:id/archive`), `DELETE /carriers/:id/hard`',
  'carrier_documents.read':
    '`GET /carriers/:id/attachments`, `GET …/:attachmentId/download`, `GET /carriers/:id/documents/overview`. For a carrier — only when granted per user',
  'carrier_documents.add':
    '`POST /carriers/:id/attachments`, `POST /carriers/:id/{vehicles,trailers,drivers}/:entityId/attachments`. For a carrier — only when granted per user',
  'carrier_documents.delete':
    '`DELETE /carriers/:id/attachments/:attachmentId`, `DELETE /vehicles/:id/attachments/:attachmentId`, `DELETE /trailers/:id/attachments/:attachmentId`, `DELETE /drivers/:id/attachments/:attachmentId`; service: the `removeAttachmentIds` field in `PATCH /vehicles/:id`, `PATCH /trailers/:id`, `PATCH /drivers/:id` (without the right — 403 `ATTACHMENT_REMOVE_FORBIDDEN`). admin and opiekun (scope: his own carriers, `@OpiekunOwns`), never granted per user',
  'carrier_documents.verify':
    '`GET /document-verification`, `GET /document-verification/count`, `GET /document-verification/:kind/:attachmentId/download`, `POST /document-verification/:kind/:attachmentId/{approve,reject}` (scope: all carriers). Never granted per user',
  'carrier_documents.edit_expiry':
    '`PATCH /carriers/:id/attachments/:attachmentId`, `PATCH /vehicles/:id/attachments/:attachmentId`, `PATCH /trailers/:id/attachments/:attachmentId`, `PATCH /drivers/:id/attachments/:attachmentId` (`{ expiresAt }`) — the expiry of an uploaded file; admin only, never granted per user',
  'vehicles.read': '`GET /vehicles`, `GET /vehicles/:id`, attachments (list, download)',
  'vehicles.rates.read':
    'service: the four rates on the vehicle card and in the «Stawki» block of the wyjazd dialog (hidden from dyspozytor; eksport and weryfikator see them only in the wyjazd dialog)',
  'vehicles.fuel_card.read': 'service: the number and PIN of the fuel card on the vehicle card',
  'vehicles.planner_transfer.request':
    '`POST /vehicles/:id/planner-transfers`, `POST /vehicles/:id/planner-resignation` (a planista asks to be taken off a vehicle), `POST /planner-transfers/:id/cancel`; together with `.decide` — `GET /planner-transfers`, `GET /lookups/planisci/transfer-targets`. Service: planista — only the current planista of the vehicle (a rezygnacja only by himself, 403 `PLANNER_RESIGNATION_FORBIDDEN` for the others), cancel — only the author',
  'vehicles.planner_transfer.decide':
    '`POST /planner-transfers/:id/{approve,reject}` (requests of both kinds; an approved rezygnacja takes the planista off), `POST /vehicles/:id/planner/unassign` (take the planista off); together with `.request` — `GET /planner-transfers`, `GET /lookups/planisci/transfer-targets`. Service: the decision — the leader of **this** `fromPlanner`, neither the author nor the recipient; taking off — the leader of the **current** planista of the vehicle',
  'vehicles.planner_history.read':
    '`GET /vehicles/:id/planner-history` (service: opiekun — his own carrier, planista — the current planista or his leader)',
  'drivers.read': '`GET /drivers`, `GET /drivers/:id`, attachments (list, download)',
  'trailers.read': '`GET /trailers`, `GET /trailers/:id`, attachments (list, download)',
  'fleet.write':
    'create, edit, deactivate / reactivate and soft-delete of vehicles, drivers, trailers (deleting their attachments — `carrier_documents.delete`); together with `carriers.write` (either of the two) — `GET /data-fill-mode`',
  'fleet.hard_delete':
    '`DELETE /drivers/:id/hard`, `DELETE /trailers/:id/hard` (vehicles have no hard-delete in the API)',
  'fleet.carrier_fields.write':
    '`PATCH /carriers/:id/trailers/:trailerId/carrier-fields` (trailer mats; scope: przewoznik — his own, `@CarrierOwns`); service: the `CARRIER_OWNED_FIELDS` keys in `POST` / `PATCH /trailers` (without the right — 403 `CARRIER_OWNED_FIELD_FORBIDDEN`). admin and przewoznik by role, opiekun — no, never granted per user',
  'gps.read':
    '`GET /integrations/gps/positions`, `GET /integrations/gps/positions/:vehicleId`, `GET /integrations/gps/trips/:vehicleId`',
  'gps.refresh': '`POST /integrations/gps/refresh`',
  'gps_devices.read':
    '`GET /gps-devices` — the registry «Urządzenia GPS»: every device, not scoped by carrier (the devices belong to myfleet). Never granted per user',
  'gps_devices.manage':
    '`POST /gps-devices`, `PATCH /gps-devices/:id` (ID and note; the number — `gps_devices.rename`), `POST /gps-devices/:id/{mount,unmount,serwis,wolny}`, `DELETE /gps-devices/:id`, `GET /gps-devices/mountable-vehicles`. Linking a number in the vehicle form — `fleet.write`. Never granted per user',
  'gps_devices.rename':
    'service: the `number` field in `PATCH /gps-devices/:id` — a new device number (without the right — 403 `GPS_DEVICE_RENAME_FORBIDDEN`). admin only, never granted per user',
  'delegations.read': '`GET /delegations`, `GET /delegations/:id`',
  'delegations.create': '`POST /delegations`, `GET /delegations/eligibility`',
  'delegations.cancel': '`POST /delegations/:id/cancel` (his own / any active one — by scope)',
  'delegations.mark_ready': '`POST /delegations/:id/ready`',
  'delegations.transit': '`POST /delegations/:id/in-transit`, `POST /delegations/:id/returned`',
  'delegations.restore':
    '`POST /delegations/:id/restore` — «Przywróć»: an auto-cancelled (`auto_stale`) wyjazd back to `zgloszony`. Never granted per user',
  'km.read':
    '`GET /vehicles/km-report` (scope: planista — his own vehicles, a leader too), `GET /vehicles/:id/daily-km`; for a carrier — without the «poniżej progu» classification',
  'km.verify':
    '`GET /vehicles/km-board`, `PUT /vehicles/:id/daily-km`, `DELETE /vehicles/:id/daily-km`, `POST /vehicles/daily-km/import/preview`, `POST /vehicles/daily-km/import` — the GPS report import',
  'km.explain':
    '`PUT /vehicles/:id/daily-km/:date/explanation` — the explanation of a day below the threshold (service: planista — only the current planista of the vehicle, a leader too, admin — any vehicle; otherwise 403 `DAILY_KM_EXPLAIN_FORBIDDEN`). Never granted per user',
  'panel.opiekun':
    '`GET /fleet/opiekun`, `GET /opiekun/carriers`, `GET /opiekun/kontrola`, `GET /alerts`, `GET /guarantee-compliance`, `GET /guarantee-episodes`',
  'panel.planista': '`GET /fleet/planista`',
  'panel.dyspozytor': '`GET /fleet/dyspozytor`',
  'panel.carrier': '`GET /fleet/my`, `GET /guarantee-compliance/me`, `GET /guarantee-episodes/me`',
  'lookups.staff': '`GET /lookups/{dyspozytor,opiekuni,planisci,teams}`',
  'lookups.carriers': '`GET /lookups/carriers`',
  'integrations.external':
    '`POST /integrations/vies/check`, `POST /integrations/whitelist/{check,search}`',
  'live.subscribe':
    '`GET /live/stream` — live updates (SSE): every staff role. Never given to a carrier, neither by role nor per user',
  'push.subscribe':
    "`GET /push/config`, `POST /push/subscriptions`, `POST /push/test` — Web Push: eksport — a new wyjazd, weryfikator — a wyjazd that became `gotowy`; the sender checks the recipient's right again when sending. `DELETE /push/subscriptions` — any signed-in user. Never granted per user",
  'users.manage': '`/users*`, `GET /lookups/users`, `GET /lookups/planisci/liders`',
  'teams.manage': '`/teams*`',
  'trailer_types.manage':
    'writes on `/trailer-types*` (create, patch, deactivate, hard); `GET /trailer-types` — any signed-in user',
  'limits.manage':
    '`GET /limits`, `PUT /limits/:isoWeek`, `POST /limits/bulk`, `GET` / `PUT /settings/kontrola` (progi Kontroli), `GET` / `PUT /settings/data-fill-mode` (tryb uzupełniania danych)',
  'audit.read': '`GET /audit`',
  'diagnostics.manage': '`GET /diagnostics/{db,mails,claims}`, `POST /diagnostics/mails/:jobId/resend`',
};

const GRANTED = '✅';
const LIDER_ROW_LABEL = '↳ + lider';

/**
 * The catalog as a GitHub-flavoured markdown table: one row per permission ×
 * the eight roles (by role, no leader flag) + «Covers». Under a permission
 * that some leader variant adds, a `↳ + lider` sub-row marks those roles —
 * and only there. Ends without a trailing newline.
 */
export function renderPermissionMatrix(): string {
  const roles: readonly Role[] = RoleSchema.options;
  const header = ['Permission', ...roles, 'Covers'];
  const align = ['---', ...roles.map(() => ':-:'), '---'];
  const rows: string[][] = [header, align];

  for (const permission of PERMISSIONS) {
    rows.push([
      `\`${permission}\``,
      ...roles.map((role) => (permissionsFor(role, false).includes(permission) ? GRANTED : '')),
      PERMISSION_DESCRIPTIONS[permission],
    ]);
    const viaLider = roles.filter((role) => addedByLider(role, permission));
    if (viaLider.length > 0) {
      rows.push([
        LIDER_ROW_LABEL,
        ...roles.map((role) => (viaLider.includes(role) ? GRANTED : '')),
        viaLider.map((role) => `\`LIDER_PERMISSIONS.${role}\``).join(', '),
      ]);
    }
  }

  return rows.map((cells) => `| ${cells.map(escapeCell).join(' | ')} |`).join('\n');
}

/** The leader flag grants `permission` to `role` and the role alone does not. */
function addedByLider(role: Role, permission: Permission): boolean {
  if (!Object.prototype.hasOwnProperty.call(LIDER_PERMISSIONS, role)) return false;
  return (
    permissionsFor(role, true).includes(permission) &&
    !permissionsFor(role, false).includes(permission)
  );
}

/** A literal `|` would split the cell — GFM needs it escaped even inside code spans. */
function escapeCell(cell: string): string {
  return cell.replace(/\|/g, '\\|');
}

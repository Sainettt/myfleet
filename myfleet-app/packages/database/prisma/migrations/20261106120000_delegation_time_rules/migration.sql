--   1. enum "DelegationCancelReason" (manual, auto_stale) and nine columns on
--      "delegations" — DDL identical to `prisma migrate diff`:
--        cancelledAt   TIMESTAMP(3), cancelledById UUID (FK → users ON DELETE
--        SET NULL), cancelReason — the cancel stamp, written on every
--        transition to `anulowany` (manual or the stale cron);
--        restoredAt    TIMESTAMP(3), restoredById UUID (FK → users ON DELETE
--        SET NULL) — the «Przywróć» stamp (admin, auto_stale rows only);
--        gpsDeviceNumberAtDeparture TEXT — GpsDevice.number at `w_trasie`;
--        breakAnchorAt / breakDeadlineAt DATE — the break snapshot at
--        `w_trasie`;
--        lateNotice BOOLEAN NOT NULL DEFAULT false — "< 48 h notice" snapshot
--        taken on create.
--      ADD COLUMN with no default / a constant default is metadata-only on
--      PG 11+ (no table rewrite). No index on the two new FKs — like
--      reportedById / verifiedById / readyById, nothing looks delegations up
--      by these actors. No new index for the stale cron either:
--      "delegations_status_departureAt_idx" (status, departureAt) covers
--      `status = 'zgloszony' AND "departureAt" < cut-off`.
--   3. Two CHECKs, added AFTER the backfill so they validate it:
--        delegation_cancel_reason_with_cancelled_at
--          ("cancelReason" IS NULL) = ("cancelledAt" IS NULL)
--        delegation_restored_at_with_restored_by
--          ("restoredAt" IS NULL) = ("restoredById" IS NULL)
--      Deliberately NOT checked:
--        - cancelledById — NULL = the system (auto_stale) or an unknown actor
--          (pre-migration manual rows), and its FK SET NULL must always fire;
--        - any tie to `status` — «Przywróć» puts the row back to `zgloszony`
--          and KEEPS the cancel stamp as history.
--      Consequence: restoredById's FK SET NULL is rejected by the CHECK, i.e. a
--      user who restored a delegation cannot be hard-deleted. Unreachable
--      today (only admins restore; the only physical user DELETE is a
--      carrier's shadow login inside the carrier hard-delete).
--   4. Two `app_config` rows — the same keys / values / descriptions as
--      APP_CONFIG_ENTRIES in prisma/seed-data.ts (the seed is create-only):
--        delegation_min_notice_hours         = 48
--        delegation_stale_grace_working_days = 1
--      `value` is a string column; `updatedAt` has no DB default (Prisma
--      `@updatedAt`) and is set to CURRENT_TIMESTAMP like earlier inserts.
--      `ON CONFLICT ("key") DO NOTHING` — an existing key is never overwritten.
--      Not on the «Ustawienia» screen (edited by SQL).
--
-- Steps 2 and 4 are idempotent (guarded by `IS NULL` / `NOT "lateNotice"` /
-- ON CONFLICT) and safe to re-run by hand. The whole script runs in Postgres'
-- implicit transaction: if a CHECK fails, nothing is applied. The enum is
-- created by CREATE TYPE in the same transaction, so step 2a may use its
-- values (unlike ALTER TYPE … ADD VALUE).

-- ── 1. Enum + columns + FKs ─────────────────────────────────────────────────
--
-- CreateEnum
CREATE TYPE "DelegationCancelReason" AS ENUM ('manual', 'auto_stale');

-- AlterTable
ALTER TABLE "delegations" ADD COLUMN     "breakAnchorAt" DATE,
ADD COLUMN     "breakDeadlineAt" DATE,
ADD COLUMN     "cancelReason" "DelegationCancelReason",
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledById" UUID,
ADD COLUMN     "gpsDeviceNumberAtDeparture" TEXT,
ADD COLUMN     "lateNotice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "restoredAt" TIMESTAMP(3),
ADD COLUMN     "restoredById" UUID;

-- AddForeignKey
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_restoredById_fkey" FOREIGN KEY ("restoredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── 2. Backfill ─────────────────────────────────────────────────────────────
--
-- 2a. Cancel stamp of the rows cancelled before this release.
UPDATE "delegations"
   SET "cancelReason" = 'manual',
       "cancelledAt"  = "updatedAt"
 WHERE "status" = 'anulowany'
   AND "cancelReason" IS NULL;

-- 2b. GPS snapshot of the departed rows — the vehicle's live device now.
UPDATE "delegations" AS d
   SET "gpsDeviceNumberAtDeparture" = g."number"
  FROM "gps_devices" AS g
 WHERE g."vehicleId" = d."vehicleId"
   AND g."deletedAt" IS NULL
   AND g."status" = 'uzywany'
   AND d."status" IN ('w_trasie', 'zjechal')
   AND d."gpsDeviceNumberAtDeparture" IS NULL;

-- 2c. "< 48 h notice" snapshot (default threshold of step 4).
UPDATE "delegations"
   SET "lateNotice" = true
 WHERE ("departureAt" - "reportedAt") < interval '48 hours'
   AND NOT "lateNotice";

-- 2d. breakAnchorAt / breakDeadlineAt — intentionally left NULL.

-- ── 3. Same-row pairs ───────────────────────────────────────────────────────
ALTER TABLE "delegations"
  ADD CONSTRAINT "delegation_cancel_reason_with_cancelled_at"
  CHECK (("cancelReason" IS NULL) = ("cancelledAt" IS NULL));

ALTER TABLE "delegations"
  ADD CONSTRAINT "delegation_restored_at_with_restored_by"
  CHECK (("restoredAt" IS NULL) = ("restoredById" IS NULL));

-- ── 4. Time-rule thresholds in app_config ───────────────────────────────────
INSERT INTO "app_config" ("key", "value", "description", "updatedAt")
VALUES
  ('delegation_min_notice_hours', '48',
   'Wyjazdy (porozumienie §3.4), godziny — minimalne wyprzedzenie zgłoszenia wyjazdu: wyjazd zgłoszony mniej niż N godzin przed planowanym wyjazdem (departureAt − reportedAt < N) nie jest objęty gwarancją — formularz wyjazdu ostrzega, wniosek jest zablokowany. Wynik zapisywany na wyjeździe przy zgłoszeniu (lateNotice): zmiana progu działa tylko na nowe wyjazdy.',
   CURRENT_TIMESTAMP),
  ('delegation_stale_grace_working_days', '1',
   'Wyjazdy, dni robocze (kalendarz polski) — wyjazd „zgłoszony”, który nie ruszył, jest anulowany automatycznie (zadanie codzienne, rano), gdy po planowanym dniu wyjazdu minie N pełnych dni roboczych (N = 1: wyjazd w piątek → anulowanie we wtorek rano). Nie dotyczy wyjazdów „Załadowany” ani przywróconych przez admina.',
   CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

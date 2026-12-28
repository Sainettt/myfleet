--   1. enum "GpsDeviceStatus" {uzywany, wolny, serwis} and table "gps_devices"
--      (number, status, vehicleId UNIQUE → vehicles ON DELETE RESTRICT, notes,
--      statusChangedAt, statusChangedById → users ON DELETE SET NULL,
--      createdAt / updatedAt / deletedAt), index (status, deletedAt). DDL
--      identical to `prisma migrate dev --create-only`.
--
--      Why every shape passes (constraints hold by construction):
--        - NULL / '' / whitespace / 'UNKNOWN' never reach the INSERT;
--        - number = key is trimmed with the same WS set, non-empty and not
--          'UNKNOWN' → both number CHECKs;
--        - DISTINCT ON (key) → one row per number → "GpsDevice_live_number_key"
--          (all inserted rows are live);
--        - each vehicle has one gpsMobilePhone → one key → a vehicle wins at
--          most one key → "gps_devices_vehicleId_key";
--        - status and vehicleId come from the SAME condition (winner live?) →
--          gps_device_uzywany_iff_vehicle; deletedAt is NULL on every inserted
--          row → gps_device_deleted_unmounted;
--        - vehicleId is the id of a row just read from "vehicles" → FK;
--          statusChangedById NULL → FK;
--        - the enum is created in this same script (CREATE TYPE, not ALTER TYPE
--          … ADD VALUE), so using its values in the same transaction is legal;
--        - no length limit on number (Zod caps it at 32 today, older rows may
--          not), no regex, no cast of user data.
--      Idempotent: keys that already have a device row (live or soft-deleted)
--      are skipped (NOT EXISTS), and `ON CONFLICT DO NOTHING` (no target —
--      covers the partial unique and the vehicleId unique) absorbs anything
--      else; re-running step 3 by hand inserts 0 rows and never overwrites a
--      device. Postgres runs the whole script in one implicit transaction: if
--      anything fails, nothing of steps 1–3 is applied.

-- ── 1. Enum, table, indexes, foreign keys (= prisma migrate diff) ───────────
--
-- CreateEnum
CREATE TYPE "GpsDeviceStatus" AS ENUM ('uzywany', 'wolny', 'serwis');

-- CreateTable
CREATE TABLE "gps_devices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" TEXT NOT NULL,
    "status" "GpsDeviceStatus" NOT NULL,
    "vehicleId" UUID,
    "notes" TEXT,
    "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statusChangedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "gps_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gps_devices_vehicleId_key" ON "gps_devices"("vehicleId");

-- CreateIndex
CREATE INDEX "gps_devices_status_deletedAt_idx" ON "gps_devices"("status", "deletedAt");

-- AddForeignKey
ALTER TABLE "gps_devices" ADD CONSTRAINT "gps_devices_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gps_devices" ADD CONSTRAINT "gps_devices_statusChangedById_fkey" FOREIGN KEY ("statusChangedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── 2. Hand-added invariants ────────────────────────────────────────────────
--
-- One live device per number; a soft-deleted device frees its number.
CREATE UNIQUE INDEX "GpsDevice_live_number_key"
  ON "gps_devices" ("number")
  WHERE "deletedAt" IS NULL;

-- uzywany ⇔ mounted. `status` is NOT NULL, so both sides are plain booleans.
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_uzywany_iff_vehicle"
  CHECK (("status" = 'uzywany') = ("vehicleId" IS NOT NULL));

-- A soft-deleted device is never mounted (with the CHECK above: never uzywany).
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_deleted_unmounted"
  CHECK ("deletedAt" IS NULL OR "vehicleId" IS NULL);

-- The number is stored trimmed (ASCII whitespace, see WS in the header) and
-- is never blank — so ' 123 ' and '123' cannot be two live devices.
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_number_trimmed_not_blank"
  CHECK ("number" <> '' AND "number" = btrim("number", E' \t\n\r\f\x0B'));

-- 'UNKNOWN' is the "no device" placeholder of migration 20260617130000.
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_number_not_placeholder"
  CHECK ("number" <> 'UNKNOWN');

-- ── 3. Backfill from vehicles.gpsMobilePhone (rules in the header) ──────────
INSERT INTO "gps_devices"
  ("number", "status", "vehicleId", "notes",
   "statusChangedAt", "statusChangedById", "createdAt", "updatedAt")
SELECT DISTINCT ON (src."key")
       src."key",
       (CASE WHEN src."deletedAt" IS NULL THEN 'uzywany' ELSE 'wolny' END)::"GpsDeviceStatus",
       CASE WHEN src."deletedAt" IS NULL THEN src."id" END,
       NULL,
       now() AT TIME ZONE 'UTC',
       NULL,
       now() AT TIME ZONE 'UTC',
       now() AT TIME ZONE 'UTC'
  FROM (
        SELECT v."id", v."createdAt", v."deletedAt",
               btrim(v."gpsMobilePhone", E' \t\n\r\f\x0B') AS "key"
          FROM "vehicles" AS v
         WHERE v."gpsMobilePhone" IS NOT NULL
       ) AS src
 WHERE src."key" <> ''
   AND src."key" <> 'UNKNOWN'
   AND NOT EXISTS (SELECT 1 FROM "gps_devices" AS d WHERE d."number" = src."key")
 ORDER BY src."key",
          (src."deletedAt" IS NULL) DESC,
          src."createdAt" DESC,
          src."id" DESC
ON CONFLICT DO NOTHING;

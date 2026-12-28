-- `gps_devices."number"` (since 20261104130000_gps_devices) stays the device's
-- identity and is not edited. `"gpsId"` is the device's OWN ID, a separate
-- free-text attribute. The column is NULLABLE on purpose: the devices of the
-- stage-9 backfill and the ones auto-created from the vehicle form (by number)
-- have no ID, and NULL = "no ID yet" (never ''). "Required on create" and
-- "a set ID cannot be cleared" are api rules, not DB ones.
--   1. ADD "gpsId" TEXT (nullable, no default) — DDL identical to `prisma
--      migrate diff`.
--   2. Hand-added (Prisma DSL cannot express them; Prisma does not introspect
--      CHECKs / partial indexes, so `migrate diff` stays empty):
--        PARTIAL UNIQUE "GpsDevice_live_gps_id_key" ON ("gpsId")
--                       WHERE "deletedAt" IS NULL AND "gpsId" IS NOT NULL
--          — one LIVE device per ID; a soft-deleted device frees its ID, any
--          number of devices may have none. (NULLs never collide in a unique
--          index anyway; the `IS NOT NULL` predicate keeps them out of the
--          index and states the intent.) Case-sensitive, like the number's
--          "GpsDevice_live_number_key": 'abc' and 'ABC' are two IDs. A
--          duplicate surfaces as Prisma P2002 with `meta.target = ["gpsId"]`
--          (parsed from the Postgres DETAIL `Key ("gpsId")=(…)`) — the api
--          maps it to 409 GPS_DEVICE_GPS_ID_TAKEN.
--        CHECK gps_device_gps_id_trimmed_not_blank
--          "gpsId" IS NULL OR ("gpsId" <> '' AND "gpsId" = btrim("gpsId", WS))
--          — the twin of gps_device_number_trimmed_not_blank: ' A1 ' and 'A1'
--          cannot be two live IDs, and '' is not a second spelling of "no ID".
--        CHECK gps_device_gps_id_length
--          "gpsId" IS NULL OR char_length("gpsId") <= 64
--      WS = the ASCII whitespace set E' \t\n\r\f\x0B' (space, TAB, LF, CR, FF,
--      VT), the same literal as the number CHECK — all ASCII, valid in any
--      server encoding, a subset of what JS `String.prototype.trim` strips, so
--      an ID trimmed by the api always passes.
--
-- Not re-runnable by hand (ADD COLUMN would fail) and not needed: Prisma
-- records it once. Postgres runs the whole script in one implicit transaction
-- (no BEGIN / COMMIT in it): if anything fails, nothing of steps 1–2 applies.

-- ── 1. New column (= prisma migrate diff) ───────────────────────────────────
--
-- AlterTable
ALTER TABLE "gps_devices" ADD COLUMN "gpsId" TEXT;

-- ── 2. Hand-added invariants ────────────────────────────────────────────────
--
-- One live device per ID; a soft-deleted device frees its ID; NULL = no ID.
CREATE UNIQUE INDEX "GpsDevice_live_gps_id_key"
  ON "gps_devices" ("gpsId")
  WHERE "deletedAt" IS NULL AND "gpsId" IS NOT NULL;

-- The ID is stored trimmed (ASCII whitespace, see WS in the header) and is
-- never blank — "no ID" is NULL only.
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_gps_id_trimmed_not_blank"
  CHECK ("gpsId" IS NULL OR ("gpsId" <> '' AND "gpsId" = btrim("gpsId", E' \t\n\r\f\x0B')));

-- ≤ 64 characters (Zod caps it at the same 64).
ALTER TABLE "gps_devices"
  ADD CONSTRAINT "gps_device_gps_id_length"
  CHECK ("gpsId" IS NULL OR char_length("gpsId") <= 64);

-- Document snapshots at departure: «wherever a
-- document gates a function, if it WAS there for the moment that matters, the
-- function stays allowed even if the document is gone now». For the wniosek /
-- reklamacja that moment is the trip's DEPARTURE (`w_trasie`) — the same idea
-- as `gpsDeviceNumberAtDeparture` (
-- migration 20261106120000_delegation_time_rules).
--   1. Two nullable columns on "delegations" — DDL identical to
--      `prisma migrate dev --create-only`:
--        agreementEffectiveAtDeparture  BOOLEAN — the vehicle was «na
--          porozumieniu» at departure: shared `isAgreementEffective` (flag
--          `agreement` + an approved live `agreement` scan);
--        carrierDocsCompleteAtDeparture BOOLEAN — shared
--          `missingCarrierDocuments(...)` was empty at departure (approved
--          live `insurance`; the `ceidg` / `krs` file of `registryKind`; the
--          `cabotage_de_insurance` file while `cabotageDe`).
--      NULL = no snapshot (never departed, or departed before this release
--      and unknown). From this release on the api writes true / false in
--      `markInTransit`, in the same update as `status`. No DEFAULT, no index
--      (nothing filters by them), no CHECK (like the GPS snapshot; «departed
--      ⇒ set» does not hold for history rows the backfill leaves NULL).
--      ADD COLUMN without a default is metadata-only (no table rewrite).
--
--      The departure instant t. `actualDepartureAt` is Warsaw wall-clock
--      LABELLED UTC (a typed 14:20 is stored `…14:20`, which is
--      13:20Z in CET / 12:20Z in CEST), while the attachment `createdAt` /
--      `reviewedAt` / `deletedAt` are real UTC (`timestamp without time
--      zone`). So
--        t   = ("actualDepartureAt" AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'UTC'
--              — the wall-clock read as Warsaw time, turned back into a UTC
--              timestamp. Both steps name their zone, so the result does not
--              depend on the session TimeZone;
--        day = "actualDepartureAt"::date
--              — the raw date part IS the Warsaw calendar day (
--              shared `startOfWallClockDayUtc`). Compared with
--              `agreementSince`, which the api writes as the Warsaw business
--              date (`startOfBusinessTodayUtc`).
--      A wall-clock inside the autumn DST overlap (02:00–02:59 on the last
--      Sunday of October) is ambiguous; Postgres picks one reading — at most
--      one hour off.
--
--      A file COUNTS at t when
--        status = 'approved'
--        AND COALESCE("reviewedAt", "createdAt") <= t
--        AND ("deletedAt" IS NULL OR "deletedAt" > t).
--      `approved` is final (only the soft delete takes a file out of play).
--      A staff upload is approved on upload with `reviewedAt` NULL, so it
--      counts from `createdAt`; a carrier upload counts from its approval
--      (`reviewedAt`). `pending` / `rejected` never count. Expiry plays no
--      part (shared `effectiveDocument` ignores it in both predicates). Files
--      moved by 20261029120000_carrier_documents_rework kept their original
--      `createdAt`, so they count from their real upload.
--
--      ONE statement for both columns. Idempotent: it fills only columns
--      that are still NULL (`COALESCE(existing, computed)`) and skips rows
--      where that would change nothing, so a value the api already wrote is
--      never overwritten and a re-run by hand is `UPDATE 0` (or fills only
--      new NULLs). ⇒ If this migration ships BEFORE the api that writes
--      the snapshots in `markInTransit`, trips departing in between are NULL;
--      re-running step 2 by hand once the api is out fills them the same way.
--      The whole script runs in Postgres' implicit transaction.
--
-- Rollback: the old api image does not know the columns (Prisma selects
-- named columns; inserts leave them NULL) — rolling the image back needs no
-- DB step. To remove the columns:
--   ALTER TABLE "delegations" DROP COLUMN "agreementEffectiveAtDeparture",
--                             DROP COLUMN "carrierDocsCompleteAtDeparture";
--   DELETE FROM "_prisma_migrations"
--    WHERE migration_name = '20261118120000_delegation_documents_at_departure';

-- ── 1. Columns ──────────────────────────────────────────────────────────────
--
-- AlterTable
ALTER TABLE "delegations" ADD COLUMN     "agreementEffectiveAtDeparture" BOOLEAN,
ADD COLUMN     "carrierDocsCompleteAtDeparture" BOOLEAN;

-- ── 2. Backfill of the departed rows (attachment history at departure) ──────
WITH dep AS (
  SELECT d.id, d."vehicleId", d."carrierId",
         (d."actualDepartureAt" AT TIME ZONE 'Europe/Warsaw') AT TIME ZONE 'UTC' AS t,
         d."actualDepartureAt"::date AS day
    FROM "delegations" AS d
   WHERE d.status IN ('w_trasie', 'zjechal', 'anulowany')
     AND d."actualDepartureAt" IS NOT NULL
), calc AS (
  SELECT dep.id, dep.t, dep.day, v."agreement", v."agreementSince",
         COALESCE(vf.scan, false)      AS scan_at_t,
         c."registryKind", c."cabotageDe",
         COALESCE(cf.insurance, false) AS insurance_at_t,
         COALESCE(cf.registry, false)  AS registry_at_t,
         COALESCE(cf.cabotage, false)  AS cabotage_at_t,
         CASE WHEN v."agreement" AND v."agreementSince" <= dep.day
                   AND COALESCE(vf.scan, false)
              THEN true END            AS agreement_at_departure,
         (COALESCE(cf.insurance, false)
          AND c."registryKind" IS NOT NULL AND COALESCE(cf.registry, false)
          AND (NOT c."cabotageDe" OR COALESCE(cf.cabotage, false)))
                                       AS docs_at_departure
    FROM dep
    JOIN "vehicles" AS v ON v.id = dep."vehicleId"
    JOIN "carriers" AS c ON c.id = dep."carrierId"
    CROSS JOIN LATERAL (
      SELECT bool_or(a.category = 'agreement') AS scan
        FROM "vehicle_attachments" AS a
       WHERE a."vehicleId" = dep."vehicleId"
         AND a.status = 'approved'
         AND COALESCE(a."reviewedAt", a."createdAt") <= dep.t
         AND (a."deletedAt" IS NULL OR a."deletedAt" > dep.t)
    ) AS vf
    CROSS JOIN LATERAL (
      SELECT bool_or(f.category = 'insurance')                     AS insurance,
             bool_or(f.category::text = c."registryKind"::text)    AS registry,
             bool_or(f.category = 'cabotage_de_insurance')         AS cabotage
        FROM "carrier_attachments" AS f
       WHERE f."carrierId" = dep."carrierId"
         AND f.status = 'approved'
         AND COALESCE(f."reviewedAt", f."createdAt") <= dep.t
         AND (f."deletedAt" IS NULL OR f."deletedAt" > dep.t)
    ) AS cf
)
UPDATE "delegations" AS d
   SET "agreementEffectiveAtDeparture"  = COALESCE(d."agreementEffectiveAtDeparture", calc.agreement_at_departure),
       "carrierDocsCompleteAtDeparture" = COALESCE(d."carrierDocsCompleteAtDeparture", calc.docs_at_departure)
  FROM calc
 WHERE calc.id = d.id
   AND ((d."agreementEffectiveAtDeparture" IS NULL AND calc.agreement_at_departure IS NOT NULL)
        OR (d."carrierDocsCompleteAtDeparture" IS NULL AND calc.docs_at_departure IS NOT NULL));

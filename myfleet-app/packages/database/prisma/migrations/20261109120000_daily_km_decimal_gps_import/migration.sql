--      CHECK `vehicle_daily_km_state_km` (20261104120000) is NOT dropped or
--      recreated by hand: on ALTER COLUMN … TYPE Postgres re-parses the
--      CHECK's original expression against the new type and re-validates it
--      during the rewrite, keeping its name. Semantics unchanged:
--        idle  ⇒ km IS NULL
--        drove ⇒ km IS NULL OR km >= 0      (now `km >= (0)::numeric`)
--      No CHECK "at most one decimal place": NUMERIC(7,1) ROUNDS on every
--      write (632.75 → 632.8, 0.04 → 0.0), so a stored value never has more
--      than one decimal. A value that ROUNDS to ≥ 1 000 000 (999 999.95 and
--      up) is a numeric-overflow error — the api's Zod caps input at
--      999 999.9 with step 0.1, otherwise it is a 500.
--      Indexes are unaffected (none covers "km").
--
-- Re-runnable by hand: step 1 reads the column in either type, step 2 on an
-- already-DECIMAL(7,1) column is a no-op, step 3 has IF NOT EXISTS. Postgres
-- runs the whole script in one implicit transaction (no BEGIN / COMMIT in it):
-- if anything fails, nothing of steps 1–3 is applied.
--
-- ── Rollback of this release ────────────────────────────────────────────────

-- ── 1. Guard: no km that DECIMAL(7,1) cannot hold ───────────────────────────
DO $$
DECLARE
  v_count bigint;
  v_rows  text;
BEGIN
  SELECT count(*) INTO v_count
    FROM "vehicle_daily_km"
   WHERE "km" >= 1000000 OR "km" <= -1000000;

  IF v_count > 0 THEN
    SELECT string_agg(format('%s (vehicle %s, %s): km %s', b."id", b."vehicleId", b."date", b."km"), '; ')
      INTO v_rows
      FROM (SELECT "id", "vehicleId", "date", "km"
              FROM "vehicle_daily_km"
             WHERE "km" >= 1000000 OR "km" <= -1000000
             ORDER BY "km" DESC, "date", "id"
             LIMIT 20) AS b;

    RAISE EXCEPTION 'daily_km_decimal_gps_import: % vehicle_daily_km row(s) have km >= 1 000 000 (or <= -1 000 000), which does not fit DECIMAL(7,1) (max 999 999.9) — nothing was applied. Fix or delete these rows by hand, then `prisma migrate resolve --rolled-back 20261109120000_daily_km_decimal_gps_import` and redeploy (see the migration header).', v_count
      USING DETAIL = 'First rows, id (vehicle, date): km — ' || v_rows;
  END IF;
END $$;

-- ── 2. km INTEGER → DECIMAL(7,1) ────────────────────────────────────────────
--
-- AlterTable
ALTER TABLE "vehicle_daily_km" ALTER COLUMN "km" SET DATA TYPE DECIMAL(7,1);

-- ── 3. VehicleStatusSource += gps_import ────────────────────────────────────
--
-- AlterEnum
ALTER TYPE "VehicleStatusSource" ADD VALUE IF NOT EXISTS 'gps_import';

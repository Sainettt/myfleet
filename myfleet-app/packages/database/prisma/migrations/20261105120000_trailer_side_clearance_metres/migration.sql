--   1. ADD "sideClearance" DECIMAL(8,2) (nullable for the moment).
--   3. SET NOT NULL — holds by construction (source NOT NULL, CASE total).
--   4. DROP "sideClearanceCm". The old column had NO CHECK and no index —
--      nothing to carry over or drop besides the column.
--   Steps 1–4 leave the table exactly as `prisma migrate diff` expects
--   (DECIMAL(8,2) NOT NULL, no default) — `migrate diff` stays empty.
--
-- Not re-runnable by hand (the source column is gone) and not needed: Prisma
-- records it once. Postgres runs the whole script in one implicit transaction
-- (no BEGIN / COMMIT in it): if anything fails, nothing of steps 1–5 applies.

-- ── 1. New column, metres ───────────────────────────────────────────────────
ALTER TABLE "trailers" ADD COLUMN "sideClearance" DECIMAL(8,2);

-- ── 2. Backfill cm → m (exact; clamp only past the DECIMAL(8,2) range) ──────
UPDATE "trailers"
   SET "sideClearance" = CASE
         WHEN "sideClearanceCm" BETWEEN -99999999 AND 99999999
           THEN "sideClearanceCm" / 100.0
         WHEN "sideClearanceCm" > 0 THEN 999999.99
         ELSE -999999.99
       END;

-- ── 3. Strict, like the column it replaces ──────────────────────────────────
ALTER TABLE "trailers" ALTER COLUMN "sideClearance" SET NOT NULL;

-- ── 4. Drop the centimetre column ───────────────────────────────────────────
ALTER TABLE "trailers" DROP COLUMN "sideClearanceCm";

-- ── 5. sideClearance >= 0 — validated unless a legacy row is negative ───────
ALTER TABLE "trailers"
  ADD CONSTRAINT "trailer_side_clearance_non_negative"
  CHECK ("sideClearance" >= 0) NOT VALID;

DO $$
DECLARE
  negative_rows bigint;
BEGIN
  SELECT count(*) INTO negative_rows FROM "trailers" WHERE "sideClearance" < 0;
  IF negative_rows = 0 THEN
    ALTER TABLE "trailers" VALIDATE CONSTRAINT "trailer_side_clearance_non_negative";
  ELSE
    RAISE WARNING 'trailer_side_clearance_non_negative left NOT VALID: % trailer(s) with a negative "sideClearance" — fix them, then VALIDATE CONSTRAINT by hand', negative_rows;
  END IF;
END
$$;

--   1. `vehicle_daily_km` gets the explanation of a low-km day: `explanation`
--      (TEXT), `explainedById` (UUID, FK → users ON DELETE SET NULL, the text
--      outlives a hard-deleted author — same as `notedById`) and `explainedAt`
--      (TIMESTAMP(3), like every other DateTime column). All three are NULL on
--      every existing row; ADD COLUMN without a default is metadata-only (no
--      table rewrite). Separate from the weryfikator's `notes`. No index on
--      `explainedById` — like `notedById` / `reviewedById`, nothing looks rows
--      up by the author. DDL identical to `prisma migrate dev --create-only`.
--
--        SELECT id, "vehicleId", "date", "state", "km"
--          FROM "vehicle_daily_km"
--         WHERE NOT (("state" = 'idle' AND "km" IS NULL)
--                 OR ("state" = 'drove' AND ("km" IS NULL OR "km" >= 0)));
--   3. Four `app_config` rows — the Kontrola thresholds, the
--      same keys / values / descriptions as APP_CONFIG_ENTRIES in
--      prisma/seed-data.ts (the seed is create-only since this release):
--        kontrola_obsadzenie_min_pct = 70   (A1)
--        kontrola_gps_min_pct        = 100  (A2)
--        kontrola_postoj_days        = 7    (A4, A5)
--        km_low_threshold            = 500  (dni poniżej progu, A6, e-mail)
--      `value` is a string column. `updatedAt` has no DB default (Prisma
--      `@updatedAt`), so it is set to CURRENT_TIMESTAMP like earlier backfills.
--      `ON CONFLICT ("key") DO NOTHING`: a key that already exists (seeded
--      earlier, or changed by an operator) is never overwritten.
--
-- Safe to re-run step 3 by hand (inserts 0 rows the second time). The whole
-- script runs in Postgres' implicit transaction: if the CHECK fails, nothing
-- of steps 1–3 is applied.
--
--   SELECT "key", "value" FROM "app_config"
--    WHERE "key" IN ('kontrola_obsadzenie_min_pct', 'kontrola_gps_min_pct',
--                    'kontrola_postoj_days', 'km_low_threshold')
--    ORDER BY "key";

-- ── 1. Explanation columns ──────────────────────────────────────────────────
--
-- AlterTable
ALTER TABLE "vehicle_daily_km" ADD COLUMN     "explainedAt" TIMESTAMP(3),
ADD COLUMN     "explainedById" UUID,
ADD COLUMN     "explanation" TEXT;

-- AddForeignKey
ALTER TABLE "vehicle_daily_km" ADD CONSTRAINT "vehicle_daily_km_explainedById_fkey" FOREIGN KEY ("explainedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "vehicle_daily_km"
  ADD CONSTRAINT "vehicle_daily_km_state_km"
  CHECK (
    ("state" = 'idle' AND "km" IS NULL)
    OR ("state" = 'drove' AND ("km" IS NULL OR "km" >= 0))
  );

-- ── 3. Kontrola thresholds in app_config ────────────────────────────────────
INSERT INTO "app_config" ("key", "value", "description", "updatedAt")
VALUES
  ('kontrola_obsadzenie_min_pct', '70',
   'Kontrola, % — minimalne obsadzenie: auta z wyjazdem w statusie w_trasie / włączone auta. Poniżej progu — alarm na kafelku „Obsadzenie”.',
   CURRENT_TIMESTAMP),
  ('kontrola_gps_min_pct', '100',
   'Kontrola, % — minimalny udział włączonych aut z GPS (urządzenie + zatwierdzona umowa GPS). Poniżej progu — alarm na kafelku „Auta z GPS”.',
   CURRENT_TIMESTAMP),
  ('kontrola_postoj_days', '7',
   'Kontrola, dni kalendarzowe (Europe/Warsaw) od ostatniego zjazdu — auto stojące dłużej niż N dni trafia na listę „Postój > N dni”, a auto na porozumieniu także na listę A5.',
   CURRENT_TIMESTAMP),
  ('km_low_threshold', '500',
   'Tablica km, km — dzień „jechał” z przebiegiem poniżej N w dniu gwarancyjnym to dzień poniżej progu: podświetlenie na tablicach wewnętrznych, wyjaśnienie planisty, kafelek A6 i codzienny e-mail do planisty.',
   CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- «+ opłaty drogowe» on the vehicle rates (2026-11-05),
-- UI contract. ONE boolean for all four EUR/km rates
-- (rateDe / rateUe / rateExport / rateImport): true = road tolls are charged
-- on top of the rate. Informational only — the claim calculation never reads
-- the vehicle rates. Every existing vehicle starts
-- UNTICKED (false); an admin ticks the ones that need it by hand.

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "ratesPlusTolls" BOOLEAN NOT NULL DEFAULT false;

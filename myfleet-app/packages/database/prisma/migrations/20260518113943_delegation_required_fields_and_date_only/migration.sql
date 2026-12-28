-- ─── Hard wipe of delegations ──────────────────────────────
--
-- No inbound FKs reference delegations(id), so CASCADE is just defensive
-- (verified via pg_constraint). RESTART IDENTITY is a no-op for UUID PKs but
-- documents intent.
TRUNCATE TABLE "delegations" RESTART IDENTITY CASCADE;

ALTER TABLE "delegations" DROP CONSTRAINT "delegation_returned_complete";

-- ─── FK re-creation prep ───────────────────────────────────
--
-- Prisma's diff requires recreating the trailerId/driverId FKs because the
-- nullability changes — drop them here, add them back at the end.
ALTER TABLE "delegations" DROP CONSTRAINT "delegations_driverId_fkey";
ALTER TABLE "delegations" DROP CONSTRAINT "delegations_trailerId_fkey";

-- ─── NOT NULL + type changes ───────────────────────────────
--
-- plannedReturnAt: TIMESTAMP(3) → DATE. The driver doesn't commit to an hour
-- at submit, only a day. Existing rows would need a USING cast, but TRUNCATE
-- above already emptied the table so the implicit cast is moot.
ALTER TABLE "delegations" ALTER COLUMN "trailerId" SET NOT NULL,
ALTER COLUMN "driverId" SET NOT NULL,
ALTER COLUMN "plannedReturnAt" SET NOT NULL,
ALTER COLUMN "plannedReturnAt" SET DATA TYPE DATE USING "plannedReturnAt"::date,
ALTER COLUMN "returnCountry" SET NOT NULL,
ALTER COLUMN "returnPostalCode" SET NOT NULL;

ALTER TABLE "delegations"
  ADD CONSTRAINT "delegation_return_country_length"
  CHECK (char_length("returnCountry") BETWEEN 2 AND 8);

-- Postal code: ≤16 chars accommodates every EU format (PL `00-001` = 6,
-- NL `1234 AB` = 7, UK `SW1A 1AA` = 8, IE `D02 XY45` = 8, …). Country-
-- specific format checking lives in shared/eu-postal-codes.ts (Zod).
ALTER TABLE "delegations"
  ADD CONSTRAINT "delegation_return_postal_code_length"
  CHECK (char_length("returnPostalCode") <= 16);

-- ─── Re-add FKs with new NOT NULL columns ──────────────────
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "trailers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delegations" ADD CONSTRAINT "delegations_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

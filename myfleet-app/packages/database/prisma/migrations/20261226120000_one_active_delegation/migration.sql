-- At most ONE active wyjazd per tractor, trailer and driver, enforced by the
-- database. The api checks this before the insert, but two simultaneous requests
-- both passed the check and both created a wyjazd.
--
-- "Active" = zgloszony / gotowy / w_trasie (ACTIVE_DELEGATION_STATUSES in the
-- api); zjechal, anulowany and soft-deleted rows never block.
--
-- Forward-only. If the data already holds two active wyjazdy for the same
-- tractor, trailer or driver, CREATE INDEX fails and names the key: finish or
-- cancel one of them, then run the migration again. Nothing is changed silently.

CREATE UNIQUE INDEX "delegations_active_vehicle_key" ON "delegations"("vehicleId")
  WHERE "status" IN ('zgloszony', 'gotowy', 'w_trasie') AND "deletedAt" IS NULL;

CREATE UNIQUE INDEX "delegations_active_trailer_key" ON "delegations"("trailerId")
  WHERE "status" IN ('zgloszony', 'gotowy', 'w_trasie') AND "deletedAt" IS NULL;

CREATE UNIQUE INDEX "delegations_active_driver_key" ON "delegations"("driverId")
  WHERE "status" IN ('zgloszony', 'gotowy', 'w_trasie') AND "deletedAt" IS NULL;

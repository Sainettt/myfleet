--   "pendingFields" TEXT[] NOT NULL DEFAULT '{}' on "carriers", "vehicles",
--   "drivers", "trailers" — the keys of the fields of THAT row which currently
--   hold an import placeholder. `{}` = the row is complete.
--
-- Domain of keys: the shared catalogue `PENDABLE_FIELDS` (packages/shared).
-- Deliberately NO CHECK against it — same precedent as "users".
-- "extraPermissions" (20261027120000_user_permission_overrides): the catalogue
-- lives in code and changes without a migration; validity is the api's job.
-- Who writes: the importer sets keys; the api only REMOVES a key, when a real
-- value of that field is saved (any update path, multipart included). While
-- the carrier, or any of its ACTIVE non-deleted vehicles / trailers / drivers,
-- has a key («braki danych»), the api refuses delegations and claims. All of that is application logic — no trigger, no CHECK.
--
-- DDL: identical to `prisma migrate diff` for `String[] @default([])` plus
-- `NOT NULL`, hand-added as in 20261027120000: Prisma never emits it for list
-- columns, but it also does not compare the nullability of array columns, so
-- `migrate diff` against the schema stays empty. NOT NULL keeps the guarantee
-- the generated client already types (`string[]`, never null). No index: the
-- four tables hold a few hundred rows, and "which records are incomplete" is
-- read per carrier together with the fleet it already loads.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
--     ALTER TABLE "carriers" DROP COLUMN "pendingFields";
--     ALTER TABLE "vehicles" DROP COLUMN "pendingFields";
--     ALTER TABLE "drivers"  DROP COLUMN "pendingFields";
--     ALTER TABLE "trailers" DROP COLUMN "pendingFields";
--     DELETE FROM "_prisma_migrations"
--      WHERE "migration_name" = '20261117150000_fleet_pending_fields';

-- AlterTable
ALTER TABLE "carriers" ADD COLUMN     "pendingFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "pendingFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "pendingFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "trailers" ADD COLUMN     "pendingFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

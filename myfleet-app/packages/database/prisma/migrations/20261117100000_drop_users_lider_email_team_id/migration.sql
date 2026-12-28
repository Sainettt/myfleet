-- DDL only, no data rewrite. ALTER TABLE takes an ACCESS EXCLUSIVE lock on
-- "users" for the moment of the catalog change (DROP COLUMN does not rewrite
-- the table) — milliseconds on a table of a few hundred rows.
--
-- After this migration a rollback to an api image OLDER than T3 is impossible
-- (it reads "users"."teamId"). Rolling back to the previous image (T3 … stage B,
-- main db56223) is fine: it reads neither column.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
-- The values are gone; only the empty columns can be restored:
--
--   ALTER TABLE "users" ADD COLUMN "liderEmail" TEXT, ADD COLUMN "teamId" UUID;
--   CREATE INDEX "users_teamId_idx" ON "users"("teamId");
--   ALTER TABLE "users" ADD CONSTRAINT "users_teamId_fkey" FOREIGN KEY ("teamId")
--     REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261117100000_drop_users_lider_email_team_id';

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_teamId_fkey";

-- DropIndex
DROP INDEX "users_teamId_idx";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "liderEmail",
DROP COLUMN "teamId";

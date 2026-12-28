-- Team: collapse the `code` (N.N.N, unique) + optional `name` pair into ONE
-- required, unique, free-form `name` («Nazwa zespołu»). The admin tab lists
-- dispatcher teams only (the planista is picked separately on the vehicle), so
-- a second label next to the identifier was noise. No format is enforced any
-- more — myfleet numbers its dispatch teams (`1.23`), but that is a
-- convention, not a rule.

-- DropIndex
DROP INDEX "teams_code_key";

-- AlterTable
ALTER TABLE "teams" DROP COLUMN "name";
ALTER TABLE "teams" RENAME COLUMN "code" TO "name";

-- CreateIndex
CREATE UNIQUE INDEX "teams_name_key" ON "teams"("name");

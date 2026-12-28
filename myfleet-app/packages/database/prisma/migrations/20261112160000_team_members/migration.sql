-- ── Rollback ────────────────────────────────────────────────────────────────
--
--   DROP TABLE "team_members";
--   DROP TYPE "TeamMemberKind";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261112160000_team_members';
--
--   --           team_members_userId_idx

-- CreateEnum
CREATE TYPE "TeamMemberKind" AS ENUM ('planista', 'dyspozytor');

-- CreateTable
CREATE TABLE "team_members" (
    "teamId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "TeamMemberKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("teamId","userId")
);

-- CreateIndex
CREATE INDEX "team_members_userId_idx" ON "team_members"("userId");

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Hand-added partial unique ─────────────────────────────────────────────
--
-- A planista is in at most one team. dyspozytor rows (T3) are not covered —
-- a dispatcher may sit in two teams. "Exactly one team per active planista"
-- is a process goal (admin UI / api), not a DB rule: the table starts empty.
CREATE UNIQUE INDEX "TeamMember_planista_one_team_key" ON "team_members" ("userId") WHERE "kind" = 'planista';

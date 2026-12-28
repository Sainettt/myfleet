-- The api does the removal in one transaction: "vehicles"."plannerId" = NULL
-- and the open journal row is closed with "validTo" = now, "endedById" = the
-- remover, "endReason" = the reason (one UPDATE). The journal must remember who
-- removed the planista and why — hence the two new nullable columns. A row
-- closed by a TRANSFER (the next row is 'transfer') and an open row keep both
-- NULL. "endReason" IS NOT NULL is the durable marker of «closed by removal»:
-- "endedById" can be nulled by its FK, the reason cannot.
--   1. Generated DDL (identical to `prisma migrate diff` from the previous
--      schema): ADD COLUMN "endReason" TEXT, "endedById" UUID (both nullable,
--      no default); FK "endedById" → "users" ON DELETE SET NULL (like
--      "actorId": the journal outlives the user row).
--
-- Untouched: every existing row gets NULL in both columns, and NULL passes all
-- four CHECKs (the closed-row CHECK reads only "endReason"); existing rows
-- closed by transfers stay «closed by transfer». No backfill — before stage B
-- no planista was ever removed. The partial unique
-- "VehiclePlannerAssignment_open_vehicle_key" (≤1 open row per vehicle),
-- vehicle_planner_assignment_valid_range / _transfer_link, the enum
-- "PlannerAssignmentSource" and "vehicles" are not changed: after a removal
-- the vehicle simply has no open row, and a later 'assign' row opens one.
--
-- `ADD COLUMN` without a DEFAULT is metadata-only (no table rewrite); each ADD
-- CONSTRAINT … CHECK scans the small journal table once under ACCESS
-- EXCLUSIVE (milliseconds); the FK validation scans the new all-NULL column.
-- An older api image ignores the columns (Prisma selects named columns) and
-- never writes them — allowed by every constraint. Postgres runs the whole
-- script in one implicit transaction (no BEGIN / COMMIT in it): if anything
-- fails, nothing applies. Not re-runnable by hand (ADD COLUMN would fail) and
-- not needed: Prisma records it once.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
-- * Rolling the api back to the previous image needs NO DB step: it neither
--   reads nor writes the columns. Removals made by the new api stay correct
--   data for the old image (closed row + vehicle without a planista — the
--   stage-A state); it just cannot show who removed and why.
-- * Dropping the columns (only together with removing stage B for good; loses
--   the removal history):
--
--     ALTER TABLE "vehicle_planner_assignments"
--       DROP CONSTRAINT "vehicle_planner_assignment_end_reason_length",
--       DROP CONSTRAINT "vehicle_planner_assignment_end_reason_not_blank",
--       DROP CONSTRAINT "vehicle_planner_assignment_ended_by_has_reason",
--       DROP CONSTRAINT "vehicle_planner_assignment_end_reason_closed",
--       DROP CONSTRAINT "vehicle_planner_assignments_endedById_fkey",
--       DROP COLUMN "endedById",
--       DROP COLUMN "endReason";
--     DELETE FROM "_prisma_migrations"
--      WHERE "migration_name" = '20261113180000_planner_assignment_end_reason';

-- ── 1. New columns + FK (= prisma migrate diff) ─────────────────────────────
--
-- AlterTable
ALTER TABLE "vehicle_planner_assignments" ADD COLUMN     "endReason" TEXT,
ADD COLUMN     "endedById" UUID;

-- AddForeignKey
ALTER TABLE "vehicle_planner_assignments" ADD CONSTRAINT "vehicle_planner_assignments_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── 2. Hand-added invariants ────────────────────────────────────────────────
--
-- A removal reason exists only on a closed row.
ALTER TABLE "vehicle_planner_assignments"
  ADD CONSTRAINT "vehicle_planner_assignment_end_reason_closed"
  CHECK ("endReason" IS NULL OR "validTo" IS NOT NULL);

-- Who removed the planista ⇒ why. One direction only: the FK's SET NULL on
-- "endedById" must keep working (see the header).
ALTER TABLE "vehicle_planner_assignments"
  ADD CONSTRAINT "vehicle_planner_assignment_ended_by_has_reason"
  CHECK ("endedById" IS NULL OR "endReason" IS NOT NULL);

-- The reason is never blank (ASCII whitespace, see WS in the header).
ALTER TABLE "vehicle_planner_assignments"
  ADD CONSTRAINT "vehicle_planner_assignment_end_reason_not_blank"
  CHECK ("endReason" IS NULL OR btrim("endReason", E' \t\n\r\f\x0B') <> '');

-- ≤ 500 characters (PLANNER_TRANSFER_REASON_MAX; Zod caps it at the same 500).
ALTER TABLE "vehicle_planner_assignments"
  ADD CONSTRAINT "vehicle_planner_assignment_end_reason_length"
  CHECK ("endReason" IS NULL OR char_length("endReason") <= 500);

-- planner_transfer_resignation — «Zrezygnuj z ciągnika»: a planista ASKS to be
-- taken off a vehicle. (stage B — the
-- removal this request ends in).
--
--   * a planista may ask to be taken off a vehicle he plans; his lider (or an
--     admin) decides and MAY REFUSE — the direct removal of stage B
--     (2026-11-13) stays as it is for admin / lider;
--   * the request reuses the transfer-request table "vehicle_planner_transfers"
--      as a request WITH NO TARGET: same inbox, same deciders (R3),
--     same R4 (the author never decides), same pending → approved / rejected /
--     cancelled lifecycle, same "≤1 pending per vehicle";
--   * approving it removes the planista EXACTLY like the direct removal: the
--     open "vehicle_planner_assignments" row is closed ("validTo",
--     "endedById" = the decider, "endReason"), "vehicles"."plannerId" → NULL,
--     no new row. The only extra: the closed row points back at the request
--     ("endTransferId"), so the journal can tell «removed on his own request»
--     from «removed by the lider / admin».
--   1. Generated DDL (identical to `prisma migrate diff` from the previous
--      schema):
--        enum "PlannerTransferKind" ('transfer', 'resignation');
--        "vehicle_planner_transfers"."kind" NOT NULL DEFAULT 'transfer' —
--          every existing row becomes a transfer, which it is;
--        "vehicle_planner_transfers"."toPlannerId" DROP NOT NULL — a
--          resignation has no target. The FK stays ON DELETE RESTRICT
--          (schema.prisma keeps `onDelete: Restrict` explicit — Prisma's default
--          for an optional relation would have been SET NULL);
--        "vehicle_planner_assignments"."endTransferId" UUID NULL + UNIQUE + FK
--          → "vehicle_planner_transfers"("id") ON DELETE RESTRICT — the approved
--          resignation that closed the row. UNIQUE: one approval closes one
--          row (1:1, like "transferId"). RESTRICT: requests are never deleted.
--      Naming the existing relation "transferId" ("AssignmentOpenedByTransfer")
--      next to the new one ("AssignmentEndedByTransfer") is Prisma-only — it
--      changes no SQL (checked with `prisma migrate diff`).
--   2. Hand-added (Prisma DSL cannot express them; Prisma does not introspect
--      CHECKs, so `migrate diff` stays empty after this script):
--        CHECK vehicle_planner_transfer_kind_target
--          ("kind" = 'resignation') = ("toPlannerId" IS NULL)
--          — a transfer always has a target, a resignation never. Both sides
--          are NOT NULL booleans ("kind" is NOT NULL), so no NULL loophole.
--        CHECK vehicle_planner_transfer_resignation_by_planner
--          "kind" <> 'resignation' OR "requestedById" = "fromPlannerId"
--          — only the planista himself files a resignation (an opiekun /
--          admin / lider who wants him off uses a transfer or the direct
--          removal). That "fromPlannerId" is still the vehicle's planista is
--          cross-table — api (U6), as for transfers.
--        CHECK vehicle_planner_assignment_end_transfer_has_reason
--          "endTransferId" IS NULL OR "endReason" IS NOT NULL
--          — a row closed by an approved resignation is a removal-closed row
--          (case b of the journal), so it carries the durable marker
--          "endReason". With vehicle_planner_assignment_end_reason_closed
--          ("endReason" ⇒ "validTo") it also keeps "endTransferId" off open
--          rows. Deliberately NOT "endTransferId ⇒ endedById": "endedById" is
--          ON DELETE SET NULL and must stay able to fire (same reasoning as
--          vehicle_planner_assignment_ended_by_has_reason).
--      None of the three can be broken by an FK action: "kind" has none,
--      "toPlannerId" / "fromPlannerId" / "requestedById" / "endTransferId" are
--      all ON DELETE RESTRICT.
--
--      Existing constraints — NONE needs a change:
--        * vehicle_planner_transfer_distinct_planners
--            CHECK ("fromPlannerId" <> "toPlannerId")
--          gives NULL for a resignation ("toPlannerId" IS NULL), and a CHECK
--          rejects only FALSE → passes; a transfer still needs another
--          planista (U2).
--        * vehicle_planner_transfer_reason_not_blank — a resignation needs a
--          reason too (U3 holds for both kinds).
--        * vehicle_planner_transfer_closed_has_decided_at /
--          vehicle_planner_transfer_rejection_has_comment — kind-agnostic.
--        * PARTIAL UNIQUE "VehiclePlannerTransfer_pending_vehicle_key"
--          ("vehicleId") WHERE "status" = 'pending' — kind-agnostic ON PURPOSE:
--          at most one pending request of EITHER kind per vehicle, so a
--          pending transfer and a pending resignation can never race to
--          approval on the same vehicle.
--        * vehicle_planner_assignment_transfer_link
--            (("source" = 'transfer') = ("transferId" IS NOT NULL))
--          — a resignation opens no row, so it never appears in "transferId";
--          the closed row keeps the "source" it was opened with.
--        * vehicle_planner_assignment_end_reason_* / _ended_by_has_reason —
--          apply to a resignation-closed row exactly as to a direct removal:
--          the api writes a non-blank (ASCII whitespace) "endReason" of
--          ≤ 500 chars. NB: if the api copies the request's "reason" there,
--          vehicle_planner_transfer_reason_not_blank is weaker (plain btrim,
--          no length CHECK) — Zod trims and caps the reason at filing
--          (PLANNER_TRANSFER_REASON_MAX = 500), so api-written rows pass.
--      Cross-table and therefore api-only: "endTransferId" points at an
--      APPROVED 'resignation' of the row's own planista ("fromPlannerId" =
--      "plannerId") on the same vehicle; "transferId" points at a 'transfer'.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
-- * Rolling the api back to the previous image needs NO DB step while no
--   'resignation' row exists:
--     SELECT count(*) FROM "vehicle_planner_transfers" WHERE "kind" = 'resignation';
--   Once one exists, the previous image fails ("Inconsistent query result:
--   Field toPlanner is required to return data, got `null`") on every read
--   that includes such a row — the transfer inboxes and the vehicle card's
--   planista history. There is no target to back-fill, so before that
--   rollback the resignation REQUESTS have to go (the journal keeps every
--   approved one as a plain removal — "endedById" / "endReason" stay, the
--   case-b1 shape the previous image already shows; audit_log keeps the
--   requests themselves):
--
--     UPDATE "vehicle_planner_assignments" SET "endTransferId" = NULL
--      WHERE "endTransferId" IS NOT NULL;
--     DELETE FROM "vehicle_planner_transfers" WHERE "kind" = 'resignation';
--
-- * Dropping the schema change (only together with removing the feature for
--   good). Step 3 — "toPlannerId" SET NOT NULL — FAILS ("column contains null
--   values") while any resignation row exists: drop the "endTransferId"
--   column first (that removes its FK, so the requests become deletable),
--   then delete the resignation requests, then restore the rest:
--
--     ALTER TABLE "vehicle_planner_assignments"
--       DROP CONSTRAINT "vehicle_planner_assignment_end_transfer_has_reason",
--       DROP CONSTRAINT "vehicle_planner_assignments_endTransferId_fkey",
--       DROP COLUMN "endTransferId";  -- drops "vehicle_planner_assignments_endTransferId_key" with it
--     DELETE FROM "vehicle_planner_transfers" WHERE "kind" = 'resignation';
--     ALTER TABLE "vehicle_planner_transfers"
--       DROP CONSTRAINT "vehicle_planner_transfer_resignation_by_planner",
--       DROP CONSTRAINT "vehicle_planner_transfer_kind_target",
--       ALTER COLUMN "toPlannerId" SET NOT NULL,
--       DROP COLUMN "kind";
--     DROP TYPE "PlannerTransferKind";
--     DELETE FROM "_prisma_migrations"
--      WHERE "migration_name" = '20261117120000_planner_transfer_resignation';

-- ── 1. Generated DDL (= prisma migrate diff) ────────────────────────────────
--
-- CreateEnum
CREATE TYPE "PlannerTransferKind" AS ENUM ('transfer', 'resignation');

-- AlterTable
ALTER TABLE "vehicle_planner_assignments" ADD COLUMN     "endTransferId" UUID;

-- AlterTable
ALTER TABLE "vehicle_planner_transfers" ADD COLUMN     "kind" "PlannerTransferKind" NOT NULL DEFAULT 'transfer',
ALTER COLUMN "toPlannerId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_planner_assignments_endTransferId_key" ON "vehicle_planner_assignments"("endTransferId");

-- AddForeignKey
ALTER TABLE "vehicle_planner_assignments" ADD CONSTRAINT "vehicle_planner_assignments_endTransferId_fkey" FOREIGN KEY ("endTransferId") REFERENCES "vehicle_planner_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── 2. Hand-added invariants ────────────────────────────────────────────────
--
-- A transfer has a target, a resignation has none.
ALTER TABLE "vehicle_planner_transfers"
  ADD CONSTRAINT "vehicle_planner_transfer_kind_target"
  CHECK (("kind" = 'resignation') = ("toPlannerId" IS NULL));

-- Only the planista himself asks to be taken off the vehicle.
ALTER TABLE "vehicle_planner_transfers"
  ADD CONSTRAINT "vehicle_planner_transfer_resignation_by_planner"
  CHECK ("kind" <> 'resignation' OR "requestedById" = "fromPlannerId");

-- A row closed by an approved resignation is a removal-closed row: it carries
-- "endReason". One direction only — see the header.
ALTER TABLE "vehicle_planner_assignments"
  ADD CONSTRAINT "vehicle_planner_assignment_end_transfer_has_reason"
  CHECK ("endTransferId" IS NULL OR "endReason" IS NOT NULL);

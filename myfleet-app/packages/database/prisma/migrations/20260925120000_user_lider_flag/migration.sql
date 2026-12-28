-- Leader flag on staff accounts: planista, dyspozytor, opiekun, pracownik and
-- eksport can each have a leader. The first scenario is a planista asking to
-- hand a vehicle over to another planista, approved by the planners' leader.
--
-- ── Why a flag and not five new `Role` values ───────────────────────────────
--
-- A leader is the SAME kind of user as the base role — same scope keys
-- (`plannerId`, `teamId`, `opiekunId`), same panel, same `@Roles`. Leadership
-- only ADDS permissions on top. So a leader planista is stored as the pair
-- `role = 'planista'` + `lider = true`, and `enum Role` is left untouched.
-- Five new enum members would have to be threaded through every `@Roles`, every
-- scope branch and every `Record<Role, …>` in the codebase, and a single miss
-- is either a hole (`OpiekunOwnershipGuard` lets any non-`opiekun` role through,
-- so a "lider_opiekun" would bypass ownership) or a 403. Never add `lider_*` to
-- `enum Role`.
--
-- ── The invariant: lider ⇒ role ∈ LIDER_ROLES ───────────────────────────────
--
-- LIDER_ROLES = planista, dyspozytor, opiekun, pracownik, eksport. `admin` does
-- not need it (can do everything) and `przewoznik` is not an employee. The list
-- lives in three places, like the assignable-role rule: shared Zod
-- (`LIDER_ROLES`, user-facing message), the api service (partial PATCH), and
-- this CHECK (the guarantee). Extending it = one line in shared `LIDER_ROLES` +
-- a new migration that drops and re-adds the constraint with the longer list.
--
-- Forward-only and additive: every existing row gets `lider = false`, so the
-- CHECK validates trivially. No index: there are few leaders per role.

-- AlterTable
ALTER TABLE "users" ADD COLUMN "lider" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "users"
  ADD CONSTRAINT "user_lider_requires_lider_role"
  CHECK (NOT "lider" OR "role" IN ('planista', 'dyspozytor', 'opiekun', 'pracownik', 'eksport'));

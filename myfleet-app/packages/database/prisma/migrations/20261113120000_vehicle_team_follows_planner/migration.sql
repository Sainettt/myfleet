-- Visible effect of a moved vehicle: the dispatchers of the planista's team now
-- see it (fleet, delegations, GPS, km — the dyspozytor scopes read
-- "dispatchTeamId" live), the dispatchers of the old team stop seeing it.
-- Delegations carry no team snapshot, so they follow the vehicle.
--
-- DATA ONLY — no DDL, `prisma migrate diff` stays empty (schema.prisma changed
-- only in comments). One UPDATE on "vehicles", column "dispatchTeamId" only. A
-- vehicle is CHANGED when all of these hold:
--   * its "plannerId" has a 'planista' row in "team_members";
--   * that team is active;
--   * the vehicle is not soft-deleted ("deletedAt" IS NULL). "active" is NOT a
--     filter: a deactivated vehicle keeps its planista and team, and its later
--     reactivation must not bring back a stale team;
--   * its "dispatchTeamId" differs from the planista's team (NULL included —
--     IS DISTINCT FROM).
-- Deterministic: the partial unique "TeamMember_planista_one_team_key" allows
-- at most one 'planista' row per user, so a vehicle joins at most one team.
-- The planista's own "users"."active" / "deletedAt" is not checked — the rule
-- is the roster row, the same as in the api.
--
-- NOT touched:
--   * vehicles without a planista ("plannerId" IS NULL);
--   * vehicles whose planista has no team, or whose team is inactive — they
--     keep their current team (NULL or an inactive one included);
--   * soft-deleted vehicles (re-deriving the team on restore is the api's job);
--   * every other column of "vehicles", incl. "updatedAt" (a data-migration
--     write, not a user edit — same as 20261029120000 / 20261106120000 /
--     20261112150000); nothing goes to audit_log, the saved pre-check output is
--     the record of what moved;
--   * "team_members", "teams", "users"."teamId" (the dispatcher roster until
--     T3), delegations, and the scope rules themselves (a dyspozytor still sees
--     the vehicles of his team — only WHICH team a vehicle is in changes).
--
-- Idempotent: the last WHERE condition skips aligned rows, a re-run is
-- UPDATE 0. Runs in Postgres' implicit transaction (no BEGIN / COMMIT). Safe
-- on a filled database: the new value comes from "team_members"."teamId",
-- which is itself an FK to "teams", so the FK "vehicles_dispatchTeamId_fkey"
-- cannot fail; only the changed vehicle rows are row-locked.
--
-- ── Rollback ────────────────────────────────────────────────────────────────

UPDATE "vehicles" AS v
   SET "dispatchTeamId" = m."teamId"
  FROM "team_members" AS m
  JOIN "teams" AS t ON t."id" = m."teamId"
 WHERE m."userId" = v."plannerId"
   AND m."kind" = 'planista'
   AND t."active" = true
   AND v."deletedAt" IS NULL
   AND v."dispatchTeamId" IS DISTINCT FROM m."teamId";

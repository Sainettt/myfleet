-- Decisions:
--   (a) A user with "teamId" set but ANOTHER role is NOT carried over. Under
--       T1/T2 the api reads "users"."teamId" only for role=dyspozytor, so such a
--       value is a leftover of an earlier role change, never shown as a
--       roster; carrying it would also break "kind matches the user's role".
--       Pre-check 3 lists them (expected: none); the column keeps the value
--       and the contract migration drops it.
--   (b) Inactive ("active" = false) and soft-deleted ("deletedAt" IS NOT NULL)
--       dispatchers ARE carried over — the same as planiści: the membership
--       stays, the roster marks them inactive (they keep "teamId" today too).
--       An INACTIVE team is no filter either — its roster moves as it is.
--   A pair (team, user) already in "team_members" — under any kind — is left
--   as it is (ON CONFLICT on the PK ("teamId", "userId") DO NOTHING). The only
--   expected case is a re-run; a 'planista' row of a dispatcher would be an
--   anomaly (pre-check 4 lists it, expected: none).
--
-- NOT touched:
--   * "users" — "teamId" stays exactly as it was (NOT nulled — the previous api
--     image reads it, see Rollback), as do "role", "active", "updatedAt";
--   * 'planista' rows of "team_members", "teams", "vehicles"."dispatchTeamId";
--   * nothing goes to audit_log — a data-migration write; the saved pre-check
--     output is the record of what was copied.
--
-- Idempotent: a re-run is INSERT 0 0. Runs in Postgres' implicit transaction
-- (no BEGIN / COMMIT). Safe on a filled database: inserts a handful of rows,
-- FK checks take KEY SHARE locks on the referenced "teams" / "users" rows
-- (ordinary UPDATEs of those rows are not blocked).
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
--   DELETE FROM "team_members" WHERE "kind" = 'dyspozytor';
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261113140000_team_members_dispatchers_backfill';

INSERT INTO "team_members" ("teamId", "userId", "kind")
SELECT u."teamId", u."id", 'dyspozytor'::"TeamMemberKind"
  FROM "users" AS u
 WHERE u."teamId" IS NOT NULL
   AND u."role" = 'dyspozytor'
ON CONFLICT ("teamId", "userId") DO NOTHING;

-- Drop the retired per-month km limits. Km limits are per ISO week since 2026-10-29: `weekly_limits` is the
-- only limits table.
--
--   SELECT count(*) AS expected_rows
--     FROM "monthly_limits" AS ml
--    CROSS JOIN LATERAL generate_series(0, 30) AS i
--    WHERE ml."month" BETWEEN 1 AND 12
--      AND EXTRACT(MONTH FROM make_date(ml."year", ml."month", 1) + i) = ml."month"
--      AND EXTRACT(ISODOW FROM make_date(ml."year", ml."month", 1) + i) = 4;
--
-- and right AFTER it `SELECT count(*) FROM "weekly_limits";` must equal it
-- (before any admin edit in /employee/limits).
--
-- DDL identical to `prisma migrate diff` from the previous schema.

-- DropTable
DROP TABLE "monthly_limits";

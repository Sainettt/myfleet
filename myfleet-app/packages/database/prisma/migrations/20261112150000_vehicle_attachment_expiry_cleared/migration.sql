-- DATA ONLY — no DDL, `prisma migrate diff` stays empty. One UPDATE on
-- "vehicle_attachments":
--   * "expiresAt"         → NULL (the date itself);
--   * "expiryNoticeStage" → NULL } expiry-cron dedup; with
--   * "expiryNoticeFor"   → NULL } no date there is nothing left to dedup.
-- EVERY row: both categories (`gps` / `agreement` — the enum has no other
-- value), every status (pending / approved / rejected), soft-deleted rows
-- included — a restored file must not bring a date back. Other columns,
-- the other three attachment tables and the MinIO objects are not touched.
-- `updatedAt` is NOT bumped (a data-migration write, not a user edit — same as
-- 20261029120000 / 20261106120000); nothing goes to audit_log, the pre-check
-- output below is the only record of the cleared dates.
--
-- KEPT on purpose: the columns "expiresAt" / "expiryNoticeStage" /
-- "expiryNoticeFor" and the partial index
-- "VehicleAttachment_live_approved_expiresAt_idx" — the shared document
-- lifecycle code reads the same columns on all four attachment tables. No
-- CHECK ("expiresAt" IS NULL) either: The date rule lives in code
-- (`DOCUMENT_EXPIRY_RULE`), never in the DB.
--
-- Idempotent: the WHERE skips rows that are already clean, a re-run is
-- `UPDATE 0`. Runs in Postgres' implicit transaction (no BEGIN / COMMIT).
-- Safe on a filled database; no guard needed — clearing a nullable column
-- cannot fail on any value.
--
-- ── Rollback of this release ────────────────────────────────────────────────

UPDATE "vehicle_attachments"
   SET "expiresAt" = NULL, "expiryNoticeStage" = NULL, "expiryNoticeFor" = NULL
 WHERE "expiresAt" IS NOT NULL OR "expiryNoticeStage" IS NOT NULL OR "expiryNoticeFor" IS NOT NULL;

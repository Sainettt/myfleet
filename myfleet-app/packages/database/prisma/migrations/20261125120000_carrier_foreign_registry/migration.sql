-- carrier_foreign_registry — third company-registry kind `foreign` (
-- variant A+).
-- A carrier registered outside Poland (first case: LEO-TRANS GmbH, HRB 12345,
-- Amtsgericht Frankfurt (Oder)) proves its existence with a foreign register
-- instead of CEIDG / KRS. The rule «exactly ONE kind per carrier + a live
-- approved file of the category with the same name» is
-- unchanged — it simply gets a third kind.
--
-- DDL only, no data is touched:
--   1. enum "CarrierRegistryKind"       += 'foreign' (after 'krs').
--   2. enum "CarrierAttachmentCategory" += 'foreign' BEFORE 'other' — the DB
--      order stays equal to schema.prisma and to shared
--      `DOCUMENT_CATEGORIES.carrier`, which follows the DB order.
--   3. "carriers"."registryCountry" TEXT NULL — ISO 3166-1 alpha-2, never PL;
--      "carriers"."registryDetails" TEXT NULL — register name and number,
--      free text 1–200. No DEFAULT: adding a nullable column without a default
--      is metadata-only, no table rewrite.
--
-- Hand-added objects on "carriers" / "carrier_attachments" — none reads the
-- category or "registryKind" (no CHECK, partial index or view), so nothing
-- else needs a change.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
--
-- * A Postgres enum value cannot be dropped in place (no DROP VALUE — the type
--   would have to be rebuilt), so the name `foreign` is permanent. Leaving the
--   value and the two NULL columns in the DB under the previous image is
--   harmless.
-- * Once a carrier has `foreign`, the previous image's Prisma client fails on
--   that row (unknown enum value) — carrier card, list, gates. The same holds
--   for ANY attachment row with category `foreign`, soft-deleted ones included
--   (archive restore and «Usuń trwale» read them through
--   [INCLUDE_SOFT_DELETED]). Before rolling the image back, no row may keep the
--   value: move every `foreign` file to `other` (it stays visible as «Inne»)
--   and put those carriers back to «no kind»:
--
--     UPDATE "carrier_attachments" SET "category" = 'other'
--      WHERE "category" = 'foreign';
--     UPDATE "carriers"
--        SET "registryKind" = NULL, "registryCountry" = NULL, "registryDetails" = NULL
--      WHERE "registryKind" = 'foreign';
--
--   (record in when it happens.)

-- AlterEnum
ALTER TYPE "CarrierRegistryKind" ADD VALUE IF NOT EXISTS 'foreign';

-- AlterEnum
ALTER TYPE "CarrierAttachmentCategory" ADD VALUE IF NOT EXISTS 'foreign' BEFORE 'other';

-- AlterTable
ALTER TABLE "carriers" ADD COLUMN "registryCountry" TEXT,
ADD COLUMN "registryDetails" TEXT;

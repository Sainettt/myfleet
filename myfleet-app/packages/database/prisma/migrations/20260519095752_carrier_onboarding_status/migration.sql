-- ─── Carrier onboarding status ─────────────────────────────
--
-- 2026-05 product decision: introduce a display-only progress marker on
-- Carrier to power the guided onboarding wizard
-- (Carrier → Vehicle → Trailer → Driver). No access gating or business
-- rule depends on it — purely an "incomplete" badge + resume-from-step
-- hint in the admin/opiekun UI.

-- CreateEnum
CREATE TYPE "OnboardingStatus" AS ENUM ('PENDING_VEHICLE', 'PENDING_TRAILER', 'PENDING_DRIVER', 'COMPLETE');

-- AlterTable
ALTER TABLE "carriers" ADD COLUMN "onboardingStatus" "OnboardingStatus" NOT NULL DEFAULT 'PENDING_VEHICLE';

-- Backfill: every pre-existing carrier row is considered fully onboarded.
-- New inserts continue to land at PENDING_VEHICLE via the column DEFAULT.
UPDATE "carriers" SET "onboardingStatus" = 'COMPLETE';

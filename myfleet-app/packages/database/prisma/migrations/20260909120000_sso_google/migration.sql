-- Google sign-in for staff accounts.
--
-- "authProvider" says how the account signs in, "googleSub" is the stable id of
-- the Google account, stored on the first sign-in. Every existing row keeps
-- `authProvider = 'local'`. Forward-only and additive.

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('local', 'google');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "authProvider" "AuthProvider" NOT NULL DEFAULT 'local',
ADD COLUMN     "googleSub" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_googleSub_key" ON "users"("googleSub");

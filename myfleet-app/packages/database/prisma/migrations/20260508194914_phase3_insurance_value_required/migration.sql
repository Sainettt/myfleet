/*
  Warnings:

  - Made the column `insuranceValue` on table `carriers` required. This step will fail if there are existing NULL values in that column.

*/

UPDATE "carriers" SET "insuranceValue" = 0 WHERE "insuranceValue" IS NULL;

-- AlterTable
ALTER TABLE "carriers" ALTER COLUMN "insuranceValue" SET NOT NULL;

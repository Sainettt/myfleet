-- AlterTable
ALTER TABLE "delegations" ADD COLUMN "readyById" UUID;
ALTER TABLE "delegations" ADD COLUMN "readyAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "delegations" ADD CONSTRAINT "delegations_readyById_fkey" FOREIGN KEY ("readyById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

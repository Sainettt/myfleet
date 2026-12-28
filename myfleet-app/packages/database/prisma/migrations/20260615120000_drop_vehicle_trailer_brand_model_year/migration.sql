-- Drop the brand / model / year attribute columns from `vehicles` and
-- `trailers` (user-confirmed full removal — UI + API + DB). These descriptive
-- fields are being removed from the product entirely; the km-guarantee flow
-- never depended on them.

-- AlterTable
ALTER TABLE "vehicles" DROP COLUMN "brand";

-- AlterTable
ALTER TABLE "vehicles" DROP COLUMN "model";

-- AlterTable
ALTER TABLE "vehicles" DROP COLUMN "year";

-- AlterTable
ALTER TABLE "trailers" DROP COLUMN "brand";

-- AlterTable
ALTER TABLE "trailers" DROP COLUMN "model";

-- AlterTable
ALTER TABLE "trailers" DROP COLUMN "year";

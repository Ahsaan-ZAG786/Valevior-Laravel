-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('ACTIVE', 'DRAFT', 'ARCHIVED');

-- DropForeignKey
ALTER TABLE "InventoryMovement" DROP CONSTRAINT "InventoryMovement_variantId_fkey";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "dimensionUnit" TEXT NOT NULL DEFAULT 'cm',
ADD COLUMN     "options" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "physical" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "productType" TEXT,
ADD COLUMN     "vendor" TEXT,
ADD COLUMN     "weightUnit" TEXT NOT NULL DEFAULT 'kg';

-- Preserve existing product status (hand-edited: Prisma's generated SQL would DROP and lose it).
-- PUBLISHED becomes ACTIVE; everything else (DRAFT, SCHEDULED) becomes DRAFT.
ALTER TABLE "Product" ADD COLUMN "status_new" "ProductStatus" NOT NULL DEFAULT 'DRAFT';
UPDATE "Product" SET "status_new" = CASE "status"::text WHEN 'PUBLISHED' THEN 'ACTIVE'::"ProductStatus" ELSE 'DRAFT'::"ProductStatus" END;
ALTER TABLE "Product" DROP COLUMN "status";
ALTER TABLE "Product" RENAME COLUMN "status_new" TO "status";

-- AlterTable
ALTER TABLE "Variant" ADD COLUMN     "allowBackorder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "costPence" INTEGER,
ADD COLUMN     "enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "imageId" TEXT,
ADD COLUMN     "optionValues" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "sku" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Collection" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Media" ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'local',
ADD COLUMN     "publicId" TEXT;

-- CreateIndex
CREATE INDEX "Product_status_createdAt_idx" ON "Product"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;


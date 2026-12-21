-- CreateEnum
CREATE TYPE "partner_english_level" AS ENUM ('NONE', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2');

-- AlterTable
ALTER TABLE "partner_applications" ADD COLUMN     "english_level" "partner_english_level";

-- AlterTable
ALTER TABLE "partner_files" ADD COLUMN     "page_count" INTEGER;

-- CreateIndex
CREATE INDEX "partner_applications_partner_space_id_english_level_idx" ON "partner_applications"("partner_space_id", "english_level");

-- A PDF has at least one page; 200 bounds what a merge of 10 files can produce.
ALTER TABLE "partner_files"
  ADD CONSTRAINT "partner_files_page_count_check" CHECK ("page_count" IS NULL OR "page_count" BETWEEN 1 AND 200);

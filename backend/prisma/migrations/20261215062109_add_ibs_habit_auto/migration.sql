-- AlterTable
ALTER TABLE "IbsHabit" ADD COLUMN "auto" TEXT;

-- Existing habits that now tick themselves from the meal log
UPDATE "IbsHabit" SET "auto" = 'ALL_MEALS' WHERE "name" = 'Did not skip a meal';
UPDATE "IbsHabit" SET "auto" = 'EARLY_DINNER' WHERE "name" = 'Light, early dinner';

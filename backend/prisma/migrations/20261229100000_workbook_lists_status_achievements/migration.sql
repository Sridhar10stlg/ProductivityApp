-- AlterTable
ALTER TABLE "Task" ADD COLUMN "wlAccount" TEXT;
ALTER TABLE "Task" ADD COLUMN "wlNature" TEXT;
ALTER TABLE "Task" ADD COLUMN "wlProject" TEXT;
ALTER TABLE "Task" ADD COLUMN "wlTools" TEXT;

-- CreateTable
CREATE TABLE "WorklogOption" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "parentId" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorklogOption_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "WorklogOption" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_WorklogEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT,
    "natureOfWork" TEXT,
    "account" TEXT,
    "projectWork" TEXT,
    "importantTasksFeatures" TEXT,
    "toolsTechSkills" TEXT,
    "remarks" TEXT,
    "attachments" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NONE',
    "rowColor" TEXT,
    "status" TEXT,
    "achievement" BOOLEAN NOT NULL DEFAULT false,
    "sourceType" TEXT NOT NULL DEFAULT 'TASK',
    "sourceId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_WorklogEntry" ("account", "attachments", "createdAt", "date", "id", "importantTasksFeatures", "natureOfWork", "priority", "projectWork", "remarks", "rowColor", "sourceId", "sourceType", "toolsTechSkills", "updatedAt") SELECT "account", "attachments", "createdAt", "date", "id", "importantTasksFeatures", "natureOfWork", "priority", "projectWork", "remarks", "rowColor", "sourceId", "sourceType", "toolsTechSkills", "updatedAt" FROM "WorklogEntry";
DROP TABLE "WorklogEntry";
ALTER TABLE "new_WorklogEntry" RENAME TO "WorklogEntry";
CREATE INDEX "WorklogEntry_date_idx" ON "WorklogEntry"("date");

-- The green row colour is now the Achievement flag
UPDATE "WorklogEntry" SET "achievement" = 1, "rowColor" = NULL WHERE "rowColor" = 'green';
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "WorklogOption_kind_idx" ON "WorklogOption"("kind");

-- CreateIndex
CREATE INDEX "WorklogOption_parentId_idx" ON "WorklogOption"("parentId");


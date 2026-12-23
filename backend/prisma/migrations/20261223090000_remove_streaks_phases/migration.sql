-- DropIndex
DROP INDEX "HabitPhase_phase_key";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "HabitPhase";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Habit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "startDate" TEXT,
    "weekdays" TEXT,
    "weeklyTarget" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Habit" ("archived", "createdAt", "group", "id", "name", "sortOrder", "startDate", "updatedAt", "weekdays", "weeklyTarget") SELECT "archived", "createdAt", "group", "id", "name", "sortOrder", "startDate", "updatedAt", "weekdays", "weeklyTarget" FROM "Habit";
DROP TABLE "Habit";
ALTER TABLE "new_Habit" RENAME TO "Habit";
CREATE UNIQUE INDEX "Habit_name_key" ON "Habit"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


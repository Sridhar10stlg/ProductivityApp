-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_IbsHabitCheck" (
    "date" TEXT NOT NULL,
    "habitId" INTEGER NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY ("date", "habitId"),
    CONSTRAINT "IbsHabitCheck_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "IbsHabit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_IbsHabitCheck" ("date", "habitId") SELECT "date", "habitId" FROM "IbsHabitCheck";
DROP TABLE "IbsHabitCheck";
ALTER TABLE "new_IbsHabitCheck" RENAME TO "IbsHabitCheck";
CREATE INDEX "IbsHabitCheck_date_idx" ON "IbsHabitCheck"("date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

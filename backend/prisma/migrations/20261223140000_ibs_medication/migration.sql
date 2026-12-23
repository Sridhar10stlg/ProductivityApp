-- IBS medication log: one row per dose (name, optional dose and time). Only adds a table.
CREATE TABLE "IbsMedication" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "time" TEXT,
    "name" TEXT NOT NULL,
    "dose" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE INDEX "IbsMedication_date_idx" ON "IbsMedication"("date");

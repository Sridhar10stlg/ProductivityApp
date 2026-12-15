-- CreateTable
CREATE TABLE "IbsHabit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "IbsHabitCheck" (
    "date" TEXT NOT NULL,
    "habitId" INTEGER NOT NULL,

    PRIMARY KEY ("date", "habitId"),
    CONSTRAINT "IbsHabitCheck_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "IbsHabit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "IbsHabit_name_key" ON "IbsHabit"("name");

-- CreateIndex
CREATE INDEX "IbsHabitCheck_date_idx" ON "IbsHabitCheck"("date");

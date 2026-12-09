-- CreateTable
CREATE TABLE "IbsDay" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "status" TEXT,
    "sickReason" TEXT,
    "fever" BOOLEAN NOT NULL DEFAULT false,
    "vomiting" BOOLEAN NOT NULL DEFAULT false,
    "tookMedication" BOOLEAN NOT NULL DEFAULT false,
    "bloating" INTEGER,
    "painMax" INTEGER,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "IbsMovement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "time" TEXT,
    "bristol" INTEGER NOT NULL,
    "urgency" INTEGER NOT NULL DEFAULT 0,
    "pain" INTEGER,
    "blood" BOOLEAN NOT NULL DEFAULT false,
    "mucus" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "IbsMeal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "time" TEXT,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "IbsTrigger" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'FOOD',
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "IbsMealTrigger" (
    "mealId" INTEGER NOT NULL,
    "triggerId" INTEGER NOT NULL,

    PRIMARY KEY ("mealId", "triggerId"),
    CONSTRAINT "IbsMealTrigger_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "IbsMeal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "IbsMealTrigger_triggerId_fkey" FOREIGN KEY ("triggerId") REFERENCES "IbsTrigger" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "IbsDay_date_key" ON "IbsDay"("date");

-- CreateIndex
CREATE INDEX "IbsMovement_date_idx" ON "IbsMovement"("date");

-- CreateIndex
CREATE INDEX "IbsMeal_date_idx" ON "IbsMeal"("date");

-- CreateIndex
CREATE UNIQUE INDEX "IbsTrigger_name_key" ON "IbsTrigger"("name");

-- Finance currency setting (single row, id 1). Only adds a table; the first read creates the row with INR.
CREATE TABLE "FinanceSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

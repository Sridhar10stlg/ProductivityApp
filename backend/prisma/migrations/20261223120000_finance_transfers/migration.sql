-- Finance transfers: an opening balance per account, and a transfer (type TRANSFER) that moves money from accountId to toAccountId.
-- Only adds columns, so no existing row is rewritten.
ALTER TABLE "Account" ADD COLUMN "openingBalance" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Transaction" ADD COLUMN "toAccountId" INTEGER REFERENCES "Account" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Transaction_toAccountId_idx" ON "Transaction"("toAccountId");

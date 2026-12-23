-- Finance, To-Do and Worklog dates become "YYYY-MM-DD" text, like Streaks and IBS: Transaction.date, Budget.startDate,
-- Task.dueDate, Task.myDayDate and WorklogEntry.date. Rewrites those four tables.
--
-- The old values were instants (milliseconds): Finance dates at midnight India time (18:30 UTC the day before), due dates at
-- midnight UTC, My Day and Worklog dates at the moment they were created. All of them are turned into the calendar day in
-- India time (UTC+5:30, i.e. 19800 seconds), which is the day each one showed in the app. Back up dev.db before applying.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Budget" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "categoryId" INTEGER NOT NULL,
    "amount" REAL NOT NULL,
    "period" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Budget_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Budget" ("amount", "categoryId", "createdAt", "id", "period", "startDate", "updatedAt") SELECT "amount", "categoryId", "createdAt", "id", "period", CASE WHEN typeof("startDate") = 'integer' THEN strftime('%Y-%m-%d', "startDate" / 1000 + 19800, 'unixepoch') WHEN "startDate" IS NULL THEN NULL ELSE substr("startDate", 1, 10) END, "updatedAt" FROM "Budget";
DROP TABLE "Budget";
ALTER TABLE "new_Budget" RENAME TO "Budget";
CREATE INDEX "Budget_categoryId_idx" ON "Budget"("categoryId");
CREATE TABLE "new_Task" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" DATETIME,
    "important" BOOLEAN NOT NULL DEFAULT false,
    "myDay" BOOLEAN NOT NULL DEFAULT false,
    "myDayDate" TEXT,
    "dueDate" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NONE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "repeatUnit" TEXT,
    "repeatEvery" INTEGER NOT NULL DEFAULT 1,
    "repeatDays" TEXT,
    "spawnedTaskId" INTEGER,
    "listId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "parentId" INTEGER,
    "level" INTEGER NOT NULL DEFAULT 0,
    "ticketKey" TEXT NOT NULL,
    CONSTRAINT "Task_listId_fkey" FOREIGN KEY ("listId") REFERENCES "TaskList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Task_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("completed", "completedAt", "createdAt", "dueDate", "id", "important", "level", "listId", "myDay", "myDayDate", "note", "parentId", "priority", "repeatDays", "repeatEvery", "repeatUnit", "sortOrder", "spawnedTaskId", "ticketKey", "title", "updatedAt") SELECT "completed", "completedAt", "createdAt", CASE WHEN typeof("dueDate") = 'integer' THEN strftime('%Y-%m-%d', "dueDate" / 1000 + 19800, 'unixepoch') WHEN "dueDate" IS NULL THEN NULL ELSE substr("dueDate", 1, 10) END, "id", "important", "level", "listId", "myDay", CASE WHEN typeof("myDayDate") = 'integer' THEN strftime('%Y-%m-%d', "myDayDate" / 1000 + 19800, 'unixepoch') WHEN "myDayDate" IS NULL THEN NULL ELSE substr("myDayDate", 1, 10) END, "note", "parentId", "priority", "repeatDays", "repeatEvery", "repeatUnit", "sortOrder", "spawnedTaskId", "ticketKey", "title", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_spawnedTaskId_key" ON "Task"("spawnedTaskId");
CREATE UNIQUE INDEX "Task_ticketKey_key" ON "Task"("ticketKey");
CREATE INDEX "Task_parentId_idx" ON "Task"("parentId");
CREATE INDEX "Task_listId_idx" ON "Task"("listId");
CREATE INDEX "Task_completed_idx" ON "Task"("completed");
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");
CREATE INDEX "Task_important_idx" ON "Task"("important");
CREATE TABLE "new_Transaction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "type" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT,
    "date" TEXT NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "accountId" INTEGER NOT NULL,
    "toAccountId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Transaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Transaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Transaction_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES "Account" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Transaction" ("accountId", "amount", "categoryId", "createdAt", "date", "description", "id", "toAccountId", "type", "updatedAt") SELECT "accountId", "amount", "categoryId", "createdAt", CASE WHEN typeof("date") = 'integer' THEN strftime('%Y-%m-%d', "date" / 1000 + 19800, 'unixepoch') WHEN "date" IS NULL THEN NULL ELSE substr("date", 1, 10) END, "description", "id", "toAccountId", "type", "updatedAt" FROM "Transaction";
DROP TABLE "Transaction";
ALTER TABLE "new_Transaction" RENAME TO "Transaction";
CREATE INDEX "Transaction_date_idx" ON "Transaction"("date");
CREATE INDEX "Transaction_toAccountId_idx" ON "Transaction"("toAccountId");
CREATE INDEX "Transaction_categoryId_idx" ON "Transaction"("categoryId");
CREATE INDEX "Transaction_accountId_idx" ON "Transaction"("accountId");
CREATE INDEX "Transaction_type_idx" ON "Transaction"("type");
CREATE TABLE "new_WorklogEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "natureOfWork" TEXT,
    "account" TEXT,
    "projectWork" TEXT,
    "importantTasksFeatures" TEXT,
    "toolsTechSkills" TEXT,
    "remarks" TEXT,
    "attachments" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NONE',
    "rowColor" TEXT,
    "sourceType" TEXT NOT NULL DEFAULT 'TASK',
    "sourceId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_WorklogEntry" ("account", "attachments", "createdAt", "date", "id", "importantTasksFeatures", "natureOfWork", "priority", "projectWork", "remarks", "rowColor", "sourceId", "sourceType", "toolsTechSkills", "updatedAt") SELECT "account", "attachments", "createdAt", CASE WHEN typeof("date") = 'integer' THEN strftime('%Y-%m-%d', "date" / 1000 + 19800, 'unixepoch') WHEN "date" IS NULL THEN NULL ELSE substr("date", 1, 10) END, "id", "importantTasksFeatures", "natureOfWork", "priority", "projectWork", "remarks", "rowColor", "sourceId", "sourceType", "toolsTechSkills", "updatedAt" FROM "WorklogEntry";
DROP TABLE "WorklogEntry";
ALTER TABLE "new_WorklogEntry" RENAME TO "WorklogEntry";
CREATE INDEX "WorklogEntry_date_idx" ON "WorklogEntry"("date");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


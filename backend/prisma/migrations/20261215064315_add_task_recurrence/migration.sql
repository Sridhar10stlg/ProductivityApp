-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Task" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" DATETIME,
    "important" BOOLEAN NOT NULL DEFAULT false,
    "myDay" BOOLEAN NOT NULL DEFAULT false,
    "myDayDate" DATETIME,
    "dueDate" DATETIME,
    "priority" TEXT NOT NULL DEFAULT 'NONE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "repeatUnit" TEXT,
    "repeatEvery" INTEGER NOT NULL DEFAULT 1,
    "repeatDays" TEXT,
    "spawnedTaskId" INTEGER,
    "listId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Task_listId_fkey" FOREIGN KEY ("listId") REFERENCES "TaskList" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("completed", "completedAt", "createdAt", "dueDate", "id", "important", "listId", "myDay", "myDayDate", "note", "priority", "sortOrder", "title", "updatedAt") SELECT "completed", "completedAt", "createdAt", "dueDate", "id", "important", "listId", "myDay", "myDayDate", "note", "priority", "sortOrder", "title", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_spawnedTaskId_key" ON "Task"("spawnedTaskId");
CREATE INDEX "Task_listId_idx" ON "Task"("listId");
CREATE INDEX "Task_completed_idx" ON "Task"("completed");
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");
CREATE INDEX "Task_important_idx" ON "Task"("important");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

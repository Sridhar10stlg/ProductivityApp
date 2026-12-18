-- Task hierarchy: Task > Sub-task > Step in one self-referencing Task table, with ticket ids (e.g. PER-12).
-- The old SubTask rows become level 1 Tasks, Worklog links to them are re-pointed, then SubTask is dropped.

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

-- Ticket counters, one per prefix
CREATE TABLE "TicketCounter" (
    "prefix" TEXT NOT NULL PRIMARY KEY,
    "next" INTEGER NOT NULL DEFAULT 1
);

-- Lists get a ticket prefix: the first three letters of the name when they are all letters, otherwise TSK
CREATE TABLE "new_TaskList" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "keyPrefix" TEXT NOT NULL DEFAULT 'TSK',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_TaskList" ("color", "createdAt", "icon", "id", "name", "sortOrder", "updatedAt", "keyPrefix")
SELECT "color", "createdAt", "icon", "id", "name", "sortOrder", "updatedAt",
       CASE WHEN upper(substr(trim("name"), 1, 3)) GLOB '[A-Z][A-Z][A-Z]' THEN upper(substr(trim("name"), 1, 3)) ELSE 'TSK' END
FROM "TaskList";
DROP TABLE "TaskList";
ALTER TABLE "new_TaskList" RENAME TO "TaskList";

-- Old sub-task id -> new task id (new ids follow the existing task ids, in the old order)
CREATE TEMP TABLE "_sub_map" AS
SELECT s."id" AS "oldId",
       (SELECT IFNULL(MAX("id"), 0) FROM "Task") + ROW_NUMBER() OVER (ORDER BY s."id") AS "newId",
       s."taskId" AS "parentId", s."title", s."completed", s."sortOrder", s."createdAt", s."updatedAt"
FROM "SubTask" s
WHERE s."taskId" IN (SELECT "id" FROM "Task");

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
    "parentId" INTEGER,
    "level" INTEGER NOT NULL DEFAULT 0,
    "ticketKey" TEXT NOT NULL,
    CONSTRAINT "Task_listId_fkey" FOREIGN KEY ("listId") REFERENCES "TaskList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Task_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Existing tasks keep their ids (ticket ids are filled in below)
INSERT INTO "new_Task" ("completed", "completedAt", "createdAt", "dueDate", "id", "important", "listId", "myDay", "myDayDate", "note", "priority", "repeatDays", "repeatEvery", "repeatUnit", "sortOrder", "spawnedTaskId", "title", "updatedAt", "parentId", "level", "ticketKey")
SELECT "completed", "completedAt", "createdAt", "dueDate", "id", "important", "listId", "myDay", "myDayDate", "note", "priority", "repeatDays", "repeatEvery", "repeatUnit", "sortOrder", "spawnedTaskId", "title", "updatedAt", NULL, 0, ''
FROM "Task";

-- Old sub-tasks become level 1 tasks in their parent's list
INSERT INTO "new_Task" ("id", "title", "completed", "completedAt", "priority", "sortOrder", "listId", "createdAt", "updatedAt", "parentId", "level", "ticketKey")
SELECT m."newId", m."title", m."completed", CASE WHEN m."completed" THEN m."updatedAt" ELSE NULL END, p."priority", m."sortOrder", p."listId", m."createdAt", m."updatedAt", m."parentId", 1, ''
FROM "_sub_map" m
JOIN "new_Task" p ON p."id" = m."parentId";

-- Worklog entries that came from a sub-task now point at the new task id
UPDATE "WorklogEntry"
SET "sourceId" = (SELECT m."newId" FROM "_sub_map" m WHERE m."oldId" = "WorklogEntry"."sourceId")
WHERE "sourceType" = 'SUBTASK' AND "sourceId" IN (SELECT "oldId" FROM "_sub_map");

-- Ticket ids, numbered per prefix in creation order
CREATE TEMP TABLE "_keys" AS
SELECT t."id", pr."prefix",
       pr."prefix" || '-' || ROW_NUMBER() OVER (PARTITION BY pr."prefix" ORDER BY t."createdAt", t."id") AS "k"
FROM "new_Task" t
JOIN (SELECT t2."id", COALESCE(l."keyPrefix", 'TSK') AS "prefix"
      FROM "new_Task" t2 LEFT JOIN "TaskList" l ON l."id" = t2."listId") pr ON pr."id" = t."id";
UPDATE "new_Task" SET "ticketKey" = (SELECT "k" FROM "_keys" WHERE "_keys"."id" = "new_Task"."id");
INSERT INTO "TicketCounter" ("prefix", "next") SELECT "prefix", COUNT(*) + 1 FROM "_keys" GROUP BY "prefix";

DROP TABLE "_keys";
DROP TABLE "_sub_map";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
DROP TABLE "SubTask";

CREATE UNIQUE INDEX "Task_spawnedTaskId_key" ON "Task"("spawnedTaskId");
CREATE UNIQUE INDEX "Task_ticketKey_key" ON "Task"("ticketKey");
CREATE INDEX "Task_parentId_idx" ON "Task"("parentId");
CREATE INDEX "Task_listId_idx" ON "Task"("listId");
CREATE INDEX "Task_completed_idx" ON "Task"("completed");
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");
CREATE INDEX "Task_important_idx" ON "Task"("important");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

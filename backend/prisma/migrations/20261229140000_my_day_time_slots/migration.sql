-- AlterTable: optional time slot for a My Day task, and the marks that its reminder and missed e-mails were sent
ALTER TABLE "Task" ADD COLUMN "startTime" TEXT;
ALTER TABLE "Task" ADD COLUMN "endTime" TEXT;
ALTER TABLE "Task" ADD COLUMN "reminderSentAt" DATETIME;
ALTER TABLE "Task" ADD COLUMN "missedSentAt" DATETIME;

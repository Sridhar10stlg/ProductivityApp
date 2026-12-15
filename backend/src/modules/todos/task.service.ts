import prisma from '../../shared/db/prisma';
import dayjs from 'dayjs';
import { CreateTaskInput, UpdateTaskInput, TaskQuery, CreateSubTaskInput, UpdateSubTaskInput } from './task.types';
import { RepeatRule, RepeatUnit, nextDueDate, parseRepeatDays } from './recurrence';
import { createWorklogFromTask, createWorklogFromSubTask } from '../worklog/worklog.service';

const taskInclude = { subtasks: { orderBy: { sortOrder: 'asc' as const } }, list: true };

function todayRange() {
  const start = dayjs().startOf('day').toDate();
  const end = dayjs().endOf('day').toDate();
  return { start, end };
}

export async function getTasks(query: TaskQuery) {
  const where: Record<string, unknown> = {};
  const { start, end } = todayRange();

  if (query.view === 'myday') {
    where.myDay = true;
    where.myDayDate = { gte: start, lte: end };
  } else if (query.view === 'important') {
    where.important = true;
  } else if (query.view === 'planned') {
    where.dueDate = { not: null };
  } else if (query.listId) {
    where.listId = parseInt(query.listId, 10);
  }
  // 'all' view = no filter

  if (query.completed !== undefined) {
    where.completed = query.completed === 'true';
  }

  return prisma.task.findMany({
    where,
    include: taskInclude,
    orderBy: [{ completed: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function getTaskById(id: number) {
  return prisma.task.findUnique({
    where: { id },
    include: taskInclude,
  });
}

const dateOnly = (d: Date | null | undefined) => (d ? dayjs(d).format('YYYY-MM-DD') : null);

// The stored repeat columns for a rule: days only apply to a weekly repeat, and "no repeat" resets the rest.
function repeatColumns(unit: RepeatUnit | null, every: number | undefined, days: string | null | undefined) {
  if (!unit) return { repeatUnit: null, repeatEvery: 1, repeatDays: null };
  return { repeatUnit: unit, repeatEvery: every ?? 1, repeatDays: unit === 'WEEKLY' ? parseRepeatDays(days)?.join(',') ?? null : null };
}

export async function createTask(data: CreateTaskInput) {
  if (data.repeatUnit && !data.dueDate) throw new Error('A repeating task needs a due date');

  return prisma.task.create({
    data: {
      title: data.title,
      note: data.note,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      priority: data.priority || 'NONE',
      listId: data.listId || null,
      important: data.important || false,
      myDay: data.myDay || false,
      myDayDate: data.myDay ? new Date() : undefined,
      ...repeatColumns(data.repeatUnit ?? null, data.repeatEvery, data.repeatDays),
    },
    include: taskInclude,
  });
}

export async function updateTask(id: number, data: UpdateTaskInput) {
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing) throw new Error('Task not found');

  const updateData: Record<string, unknown> = {};

  if (data.title !== undefined) updateData.title = data.title;
  if (data.note !== undefined) updateData.note = data.note;
  if (data.important !== undefined) updateData.important = data.important;
  if (data.priority !== undefined) updateData.priority = data.priority;
  if (data.listId !== undefined) updateData.listId = data.listId;
  if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

  let completingNow = false;
  if (data.completed !== undefined) {
    updateData.completed = data.completed;
    updateData.completedAt = data.completed ? new Date() : null;
    completingNow = data.completed === true;
  }

  if (data.myDay !== undefined) {
    updateData.myDay = data.myDay;
    updateData.myDayDate = data.myDay ? new Date() : null;
  }

  if (data.dueDate !== undefined) {
    updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  }

  // Repeat rule: work out the rule the task will have after this update, and check it makes sense.
  const touchesRepeat = data.repeatUnit !== undefined || data.repeatEvery !== undefined || data.repeatDays !== undefined;
  const unitAfter = (data.repeatUnit !== undefined ? data.repeatUnit : (existing.repeatUnit as RepeatUnit | null)) ?? null;
  const dueAfter = data.dueDate !== undefined ? (data.dueDate ? data.dueDate : null) : existing.dueDate;
  if (unitAfter && !dueAfter) throw new Error('A repeating task needs a due date. Remove the repeat first to clear the due date.');
  if (touchesRepeat) {
    Object.assign(
      updateData,
      repeatColumns(
        unitAfter,
        data.repeatEvery ?? existing.repeatEvery,
        data.repeatDays !== undefined ? data.repeatDays : existing.repeatDays
      )
    );
  }

  // Reopening a task that already spawned its next occurrence: take the new one back, unless it has been completed.
  let removeSpawnedId: number | null = null;
  if (data.completed === false && existing.completed && existing.spawnedTaskId) {
    const spawned = await prisma.task.findUnique({ where: { id: existing.spawnedTaskId } });
    if (spawned && !spawned.completed) {
      removeSpawnedId = spawned.id;
      updateData.spawnedTaskId = null;
    }
  }

  // Completing a repeating task (a real open -> done change) creates the next occurrence, once.
  const rule: RepeatRule | null = unitAfter
    ? {
        unit: unitAfter,
        every: (updateData.repeatEvery as number | undefined) ?? existing.repeatEvery,
        days: parseRepeatDays((updateData.repeatDays as string | null | undefined) !== undefined ? (updateData.repeatDays as string | null) : existing.repeatDays),
      }
    : null;
  const wantsNext = completingNow && !existing.completed && !!rule && !!dueAfter;
  const spawnedStillThere = existing.spawnedTaskId ? !!(await prisma.task.findUnique({ where: { id: existing.spawnedTaskId }, select: { id: true } })) : false;

  const { task, nextTask } = await prisma.$transaction(async (tx) => {
    if (removeSpawnedId) await tx.task.delete({ where: { id: removeSpawnedId } });

    let next: Awaited<ReturnType<typeof tx.task.create>> | null = null;
    if (wantsNext && !spawnedStillThere && rule && dueAfter) {
      const due = dateOnly(dueAfter instanceof Date ? dueAfter : new Date(dueAfter)) as string;
      const nextDue = nextDueDate(rule, due, dayjs().format('YYYY-MM-DD'));
      const subtasks = await tx.subTask.findMany({ where: { taskId: id }, orderBy: { sortOrder: 'asc' } });
      next = await tx.task.create({
        data: {
          title: (updateData.title as string | undefined) ?? existing.title,
          note: ((updateData.note as string | null | undefined) !== undefined ? (updateData.note as string | null) : existing.note),
          listId: ((updateData.listId as number | null | undefined) !== undefined ? (updateData.listId as number | null) : existing.listId),
          important: (updateData.important as boolean | undefined) ?? existing.important,
          priority: (updateData.priority as string | undefined) ?? existing.priority,
          sortOrder: existing.sortOrder,
          dueDate: new Date(nextDue),
          repeatUnit: rule.unit,
          repeatEvery: rule.every,
          repeatDays: rule.days ? rule.days.join(',') : null,
          // Subtasks come across unticked
          subtasks: { create: subtasks.map((s) => ({ title: s.title, sortOrder: s.sortOrder })) },
        },
      });
      updateData.spawnedTaskId = next.id;
    }

    const updated = await tx.task.update({ where: { id }, data: updateData, include: taskInclude });
    return { task: updated, nextTask: next };
  });

  if (completingNow) {
    // Check that it wasn't already completed before this update
    const wasAlreadyCompleted = await prisma.worklogEntry.findFirst({ where: { sourceType: 'TASK', sourceId: id } });
    if (!wasAlreadyCompleted) {
      await createWorklogFromTask({
        taskId: id,
        taskTitle: task.title,
        priority: task.priority,
        completedAt: new Date(),
      });
    }
  }

  // The new occurrence rides along so the UI can say when the next one is due
  return nextTask ? { ...task, nextTask: await getTaskById(nextTask.id) } : task;
}

export async function deleteTask(id: number) {
  return prisma.task.delete({ where: { id } });
}

// ─── Sub-tasks ──────────────────────────────────────

export async function createSubTask(taskId: number, data: CreateSubTaskInput) {
  return prisma.subTask.create({
    data: { title: data.title, taskId },
  });
}

export async function updateSubTask(id: number, data: UpdateSubTaskInput) {
  const subtask = await prisma.subTask.update({
    where: { id },
    data,
    include: { task: true },
  });

  if (data.completed === true) {
    const existing = await prisma.worklogEntry.findFirst({ where: { sourceType: 'SUBTASK', sourceId: id } });
    if (!existing) {
      await createWorklogFromSubTask({
        subTaskId: id,
        subTaskTitle: subtask.title,
        parentTaskTitle: subtask.task.title,
        priority: subtask.task.priority,
        completedAt: new Date(),
      });
    }
  }

  return subtask;
}

export async function deleteSubTask(id: number) {
  return prisma.subTask.delete({ where: { id } });
}

// ─── Stats ──────────────────────────────────────────

export async function getStats() {
  const { start, end } = todayRange();

  const [myDayCount, importantCount, plannedCount, allCount, lists] = await Promise.all([
    prisma.task.count({ where: { myDay: true, myDayDate: { gte: start, lte: end }, completed: false } }),
    prisma.task.count({ where: { important: true, completed: false } }),
    prisma.task.count({ where: { dueDate: { not: null }, completed: false } }),
    prisma.task.count({ where: { completed: false } }),
    prisma.taskList.findMany({
      select: { id: true, _count: { select: { tasks: { where: { completed: false } } } } },
    }),
  ]);

  const listCounts: Record<number, number> = {};
  for (const list of lists) {
    listCounts[list.id] = list._count.tasks;
  }

  return { myDay: myDayCount, important: importantCount, planned: plannedCount, all: allCount, lists: listCounts };
}

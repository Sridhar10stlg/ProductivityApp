import { Prisma } from '@prisma/client';
import prisma from '../../shared/db/prisma';
import dayjs from 'dayjs';
import { CreateTaskInput, UpdateTaskInput, TaskQuery, CreateSubTaskInput, UpdateSubTaskInput } from './task.types';
import { RepeatRule, RepeatUnit, nextDueDate, parseRepeatDays } from './recurrence';
import { createWorklogFromTask, createWorklogFromSubTask, createWorklogFromStep } from '../worklog/worklog.service';
import { HttpError } from '../../shared/utils/httpError';

// Task > Sub-task > Step: one self-referencing Task table. level 0 = task, 1 = sub-task, 2 = step. A sub-task or step always
// lives in its parent's list, and every item has a ticket id such as PER-12 that is assigned once and never changes.

type Tx = Prisma.TransactionClient;
const DEFAULT_PREFIX = 'TSK';
const MAX_LEVEL = 2;
const byOrder = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];

const parentSelect = { select: { id: true, title: true, ticketKey: true, level: true } };

// The item, its children and its children's children (a task shows sub-tasks, a sub-task shows steps), its list and the
// two levels of parents above it (for the breadcrumb).
const taskInclude = {
  list: true,
  children: { orderBy: byOrder, include: { children: { orderBy: byOrder } } },
  parent: { select: { ...parentSelect.select, parent: parentSelect } },
} satisfies Prisma.TaskInclude;

type TaskTree = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

// Replaces the raw `parent` chain with `ancestors`, top-down: [task, sub-task] for a step, [task] for a sub-task, [] for a task.
function present(task: TaskTree) {
  const { parent, ...rest } = task;
  const ancestors: { id: number; title: string; ticketKey: string; level: number }[] = [];
  if (parent) {
    if (parent.parent) ancestors.push({ id: parent.parent.id, title: parent.parent.title, ticketKey: parent.parent.ticketKey, level: parent.parent.level });
    ancestors.push({ id: parent.id, title: parent.title, ticketKey: parent.ticketKey, level: parent.level });
  }
  return { ...rest, ancestors };
}

function todayRange() {
  const start = dayjs().startOf('day').toDate();
  const end = dayjs().endOf('day').toDate();
  return { start, end };
}

// ─── Ticket ids ─────────────────────────────────────

// The next ticket id for a list's prefix (PER-12). The counter is per prefix, so two lists sharing a prefix never clash,
// and a number is never handed out twice.
export async function nextTicketKey(tx: Tx, listId: number | null) {
  const list = listId ? await tx.taskList.findUnique({ where: { id: listId }, select: { keyPrefix: true } }) : null;
  const prefix = list?.keyPrefix || DEFAULT_PREFIX;
  const counter = await tx.ticketCounter.upsert({ where: { prefix }, update: { next: { increment: 1 } }, create: { prefix, next: 2 } });
  return `${prefix}-${counter.next - 1}`;
}

// ─── Reading ────────────────────────────────────────

const SEARCH_LIMIT = 100;

// Search: ticket id, title or note, over every level, list and status (completed included). Exact ticket id first, then ids that
// start with the text, then the rest, open items before completed ones.
async function searchTasks(q: string) {
  const text = q.trim();
  const found = await prisma.task.findMany({
    where: { OR: [{ ticketKey: { contains: text } }, { title: { contains: text } }, { note: { contains: text } }] },
    include: taskInclude,
    orderBy: [{ completed: 'asc' }, { updatedAt: 'desc' }],
    take: SEARCH_LIMIT,
  });
  const needle = text.toLowerCase();
  const rank = (t: { ticketKey: string }) => {
    const key = t.ticketKey.toLowerCase();
    return key === needle ? 0 : key.startsWith(needle) ? 1 : 2;
  };
  return found.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map(({ t }) => present(t));
}

export async function getTaskByKey(key: string) {
  const task = await prisma.task.findUnique({ where: { ticketKey: key.trim().toUpperCase() }, include: taskInclude });
  return task ? present(task) : null;
}

export async function getTasks(query: TaskQuery) {
  if (query.q) return searchTasks(query.q);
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
  if (query.topLevelOnly === 'true') where.level = 0;

  // Sub-tasks and steps are rows of their own, in the same views as tasks
  const tasks = await prisma.task.findMany({
    where,
    include: taskInclude,
    orderBy: [{ completed: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
  return tasks.map(present);
}

// Manual order: the task at position i gets sortOrder i. Used by drag and drop in the list.
export async function reorderTasks(ids: number[]) {
  if (new Set(ids).size !== ids.length) throw HttpError.badRequest('The same task is listed twice');
  const found = await prisma.task.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw HttpError.notFound('One of the tasks no longer exists');
  await prisma.$transaction(ids.map((id, i) => prisma.task.update({ where: { id }, data: { sortOrder: i } })));
}

export async function getTaskById(id: number) {
  const task = await prisma.task.findUnique({ where: { id }, include: taskInclude });
  return task ? present(task) : null;
}

// ─── Creating ───────────────────────────────────────

const dateOnly = (d: Date | null | undefined) => (d ? dayjs(d).format('YYYY-MM-DD') : null);

// The stored repeat columns for a rule: days only apply to a weekly repeat, and "no repeat" resets the rest.
function repeatColumns(unit: RepeatUnit | null, every: number | undefined, days: string | null | undefined) {
  if (!unit) return { repeatUnit: null, repeatEvery: 1, repeatDays: null };
  return { repeatUnit: unit, repeatEvery: every ?? 1, repeatDays: unit === 'WEEKLY' ? parseRepeatDays(days)?.join(',') ?? null : null };
}

export async function createTask(data: CreateTaskInput) {
  const parent = data.parentId ? await prisma.task.findUnique({ where: { id: data.parentId } }) : null;
  if (data.parentId && !parent) throw HttpError.notFound('Parent task not found');
  if (parent && parent.level >= MAX_LEVEL) throw HttpError.badRequest('A step cannot have sub-tasks');
  if (parent && data.repeatUnit) throw HttpError.badRequest('Only a top-level task can repeat');
  if (data.repeatUnit && !data.dueDate) throw HttpError.badRequest('A repeating task needs a due date');

  const id = await prisma.$transaction(async (tx) => {
    const listId = parent ? parent.listId : data.listId || null; // a sub-task or step follows its parent's list
    const ticketKey = await nextTicketKey(tx, listId);
    let sortOrder = 0;
    if (parent) {
      const last = await tx.task.aggregate({ where: { parentId: parent.id }, _max: { sortOrder: true } });
      sortOrder = (last._max.sortOrder ?? -1) + 1; // new sub-tasks and steps go at the end
    }
    const created = await tx.task.create({
      data: {
        title: data.title,
        note: data.note,
        dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
        priority: data.priority || 'NONE',
        listId,
        important: data.important || false,
        myDay: data.myDay || false,
        myDayDate: data.myDay ? new Date() : undefined,
        parentId: parent?.id ?? null,
        level: parent ? parent.level + 1 : 0,
        ticketKey,
        sortOrder,
        ...repeatColumns(data.repeatUnit ?? null, data.repeatEvery, data.repeatDays),
      },
    });
    return created.id;
  });
  return getTaskById(id);
}

// ─── Updating ───────────────────────────────────────

// Copies a task's sub-tasks (and their steps) under a new parent, unticked. Their own due dates move by the same number of
// days as the parent's did. New ticket ids are assigned.
async function copyChildren(tx: Tx, fromId: number, toId: number, listId: number | null, level: number, shiftDays: number) {
  const kids = await tx.task.findMany({ where: { parentId: fromId }, orderBy: byOrder });
  for (const k of kids) {
    const copy = await tx.task.create({
      data: {
        title: k.title,
        note: k.note,
        important: k.important,
        priority: k.priority,
        sortOrder: k.sortOrder,
        dueDate: k.dueDate ? dayjs(k.dueDate).add(shiftDays, 'day').toDate() : null,
        listId,
        parentId: toId,
        level,
        ticketKey: await nextTicketKey(tx, listId),
      },
    });
    if (level < MAX_LEVEL) await copyChildren(tx, k.id, copy.id, listId, level + 1, shiftDays);
  }
}

export async function updateTask(id: number, data: UpdateTaskInput) {
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing) throw HttpError.notFound('Task not found');

  const updateData: Record<string, unknown> = {};

  if (data.title !== undefined) updateData.title = data.title;
  if (data.note !== undefined) updateData.note = data.note;
  if (data.important !== undefined) updateData.important = data.important;
  if (data.priority !== undefined) updateData.priority = data.priority;
  if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

  // A sub-task or step always lives in its parent's list; moving a task moves everything under it.
  const movesList = data.listId !== undefined && data.listId !== existing.listId;
  if (movesList && existing.level > 0) throw HttpError.badRequest("A sub-task or step follows its parent's list. Move the parent task instead.");
  if (data.listId !== undefined) updateData.listId = data.listId;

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
  if (existing.level > 0 && unitAfter) throw HttpError.badRequest('Only a top-level task can repeat');
  const dueAfter = data.dueDate !== undefined ? (data.dueDate ? data.dueDate : null) : existing.dueDate;
  if (unitAfter && !dueAfter) throw HttpError.badRequest('A repeating task needs a due date. Remove the repeat first to clear the due date.');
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

  // "Complete all": the open sub-tasks and steps under it are completed with it (found after the update, inside the transaction)
  const closeChildren = completingNow && !existing.completed && data.completeChildren === true;
  const closedChildIds: number[] = [];

  const { nextTaskId } = await prisma.$transaction(async (tx) => {
    if (removeSpawnedId) await tx.task.delete({ where: { id: removeSpawnedId } }); // its sub-tasks and steps go with it

    let nextId: number | null = null;
    if (wantsNext && !spawnedStillThere && rule && dueAfter) {
      const due = dateOnly(dueAfter instanceof Date ? dueAfter : new Date(dueAfter)) as string;
      const nextDue = nextDueDate(rule, due, dayjs().format('YYYY-MM-DD'));
      const listAfter = ((updateData.listId as number | null | undefined) !== undefined ? (updateData.listId as number | null) : existing.listId);
      const next = await tx.task.create({
        data: {
          title: (updateData.title as string | undefined) ?? existing.title,
          note: ((updateData.note as string | null | undefined) !== undefined ? (updateData.note as string | null) : existing.note),
          listId: listAfter,
          important: (updateData.important as boolean | undefined) ?? existing.important,
          priority: (updateData.priority as string | undefined) ?? existing.priority,
          sortOrder: existing.sortOrder,
          dueDate: new Date(nextDue),
          repeatUnit: rule.unit,
          repeatEvery: rule.every,
          repeatDays: rule.days ? rule.days.join(',') : null,
          level: 0,
          ticketKey: await nextTicketKey(tx, listAfter),
        },
      });
      // The whole tree comes across unticked (sub-tasks, and their steps)
      const shift = dayjs(nextDue).diff(dayjs(due), 'day');
      await copyChildren(tx, id, next.id, listAfter, 1, shift);
      updateData.spawnedTaskId = next.id;
      nextId = next.id;
    }

    await tx.task.update({ where: { id }, data: updateData });
    if (closeChildren) {
      let level = [id];
      while (level.length > 0) {
        const open = await tx.task.findMany({ where: { parentId: { in: level } }, select: { id: true, completed: true } });
        closedChildIds.push(...open.filter((k) => !k.completed).map((k) => k.id));
        level = open.map((k) => k.id);
      }
      if (closedChildIds.length > 0) {
        await tx.task.updateMany({ where: { id: { in: closedChildIds } }, data: { completed: true, completedAt: new Date() } });
      }
    }
    if (movesList) {
      // everything under a task follows it into the new list
      await tx.task.updateMany({ where: { parentId: id }, data: { listId: data.listId as number | null } });
      await tx.task.updateMany({ where: { parent: { parentId: id } }, data: { listId: data.listId as number | null } });
    }
    return { nextTaskId: nextId };
  });

  const task = (await getTaskById(id)) as NonNullable<Awaited<ReturnType<typeof getTaskById>>>;

  if (completingNow) await logWorklog(task);
  for (const childId of closedChildIds) {
    const child = await getTaskById(childId);
    if (child) await logWorklog(child);
  }

  // The new occurrence rides along so the UI can say when the next one is due
  return nextTaskId ? { ...task, nextTask: await getTaskById(nextTaskId) } : task;
}

// One Worklog entry per completed item, whatever its level. The guard on sourceType + sourceId keeps a reopened and
// re-completed item from being logged twice.
async function logWorklog(task: NonNullable<Awaited<ReturnType<typeof getTaskById>>>) {
  const sourceType = task.level === 0 ? 'TASK' : task.level === 1 ? 'SUBTASK' : 'STEP';
  const already = await prisma.worklogEntry.findFirst({ where: { sourceType, sourceId: task.id } });
  if (already) return;
  const completedAt = new Date();
  if (task.level === 0) {
    await createWorklogFromTask({ taskId: task.id, taskTitle: task.title, priority: task.priority, completedAt });
  } else if (task.level === 1) {
    await createWorklogFromSubTask({
      subTaskId: task.id,
      subTaskTitle: task.title,
      parentTaskTitle: task.ancestors[0]?.title ?? '',
      priority: task.priority,
      completedAt,
    });
  } else {
    await createWorklogFromStep({
      stepId: task.id,
      stepTitle: task.title,
      parentTaskTitle: task.ancestors[0]?.title ?? '',
      subTaskTitle: task.ancestors[1]?.title ?? '',
      priority: task.priority,
      completedAt,
    });
  }
}

// Deleting an item deletes everything under it (sub-tasks, steps)
export async function deleteTask(id: number) {
  return prisma.task.delete({ where: { id } });
}

// ─── Sub-task routes (kept as thin wrappers: a sub-task is a task with a parent) ───

export async function createSubTask(taskId: number, data: CreateSubTaskInput) {
  return createTask({ title: data.title, parentId: taskId });
}

export async function updateSubTask(id: number, data: UpdateSubTaskInput) {
  return updateTask(id, data);
}

export async function deleteSubTask(id: number) {
  return deleteTask(id);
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

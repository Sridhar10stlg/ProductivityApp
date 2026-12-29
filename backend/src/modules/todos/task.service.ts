import { Prisma } from '@prisma/client';
import prisma from '../../shared/db/prisma';
import dayjs from 'dayjs';
import { toDay, todayDay } from '../../shared/utils/dateText';
import type { CompletionDetails } from '../worklog/worklog.types';
import { CreateTaskInput, UpdateTaskInput, TaskQuery, CreateSubTaskInput, UpdateSubTaskInput } from './task.types';
import { RepeatRule, RepeatUnit, nextDueDate, parseRepeatDays } from './recurrence';
import { createWorklogFromTask } from '../worklog/worklog.service';
import { learnOptions } from '../worklog/worklogOptions.service';
import { autoLogLeetCode } from '../streaks/leetcode.autolog';
import { HttpError } from '../../shared/utils/httpError';

// Task > Sub-task > Step: one self-referencing Task table. level 0 = task, 1 = sub-task, 2 = step. A sub-task or step always
// lives in its parent's list, and every item has a ticket id such as PER-12 that is assigned once and never changes.

type Tx = Prisma.TransactionClient;
const DEFAULT_PREFIX = 'TSK';
const MAX_LEVEL = 2;
const byOrder = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }];

const parentSelect = { select: { id: true, title: true, ticketKey: true, level: true, wlNature: true, wlAccount: true, wlProject: true, wlTools: true } };

// The item, its children and its children's children (a task shows sub-tasks, a sub-task shows steps), its list and the
// two levels of parents above it (for the breadcrumb).
const taskInclude = {
  list: true,
  children: { orderBy: byOrder, include: { children: { orderBy: byOrder } } },
  parent: { select: { ...parentSelect.select, parent: parentSelect } },
} satisfies Prisma.TaskInclude;

type TaskTree = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

type WlHolder = { wlNature: string | null; wlAccount: string | null; wlProject: string | null; wlTools: string | null };

// The Workbook details an item will be logged with: its own, else the nearest item above it that has them (nearest first in `chain`)
function effectiveDetails(chain: (WlHolder | null | undefined)[]) {
  const pick = (f: keyof WlHolder) => chain.map((t) => t?.[f]?.trim() || null).find(Boolean) ?? null;
  return { nature: pick('wlNature'), account: pick('wlAccount'), project: pick('wlProject'), tools: pick('wlTools') };
}

// Replaces the raw `parent` chain with `ancestors`, top-down: [task, sub-task] for a step, [task] for a sub-task, [] for a task.
// `wlEffective` is what each item (and each child under it) would be logged with, so the UI knows what it still has to ask for.
function present(task: TaskTree) {
  const { parent, ...rest } = task;
  const ancestors: { id: number; title: string; ticketKey: string; level: number }[] = [];
  if (parent) {
    if (parent.parent) ancestors.push({ id: parent.parent.id, title: parent.parent.title, ticketKey: parent.parent.ticketKey, level: parent.parent.level });
    ancestors.push({ id: parent.id, title: parent.title, ticketKey: parent.ticketKey, level: parent.level });
  }
  const above = [parent, parent?.parent]; // nearest first
  return {
    ...rest,
    children: rest.children.map((c) => ({
      ...c,
      wlEffective: effectiveDetails([c, task, ...above]),
      children: c.children.map((g) => ({ ...g, wlEffective: effectiveDetails([g, c, task, ...above]) })),
    })),
    ancestors,
    wlEffective: effectiveDetails([task, ...above]),
  };
}

// Due dates and the My Day mark are "YYYY-MM-DD" days (see dateText.ts)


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

// The time slot columns for a start and optional end ("HH:mm"), after checking they make sense. Resets the "e-mail sent" marks.
function slotColumns(start: string | null, end: string | null, inMyDay = true) {
  if (!inMyDay) throw HttpError.badRequest('Add the task to My Day before giving it a time');
  if (end && !start) throw HttpError.badRequest('Give a start time before an end time');
  if (start && end && end <= start) throw HttpError.badRequest('The end time must be after the start time');
  // A slot that is already over when it is saved never sends a "missed" mail (it would arrive the same minute)
  const now = new Date();
  const over = start !== null && (end ?? start) <= `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return { startTime: start, endTime: end, reminderSentAt: null, missedSentAt: over ? now : null };
}

export async function getTasks(query: TaskQuery) {
  if (query.q) return searchTasks(query.q);
  const where: Record<string, unknown> = {};

  if (query.view === 'myday') {
    where.myDay = true;
    where.myDayDate = todayDay();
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


// The stored repeat columns for a rule: days only apply to a weekly repeat, and "no repeat" resets the rest.
function repeatColumns(unit: RepeatUnit | null, every: number | undefined, days: string | null | undefined) {
  if (!unit) return { repeatUnit: null, repeatEvery: 1, repeatDays: null };
  return { repeatUnit: unit, repeatEvery: every ?? 1, repeatDays: unit === 'WEEKLY' ? parseRepeatDays(days)?.join(',') ?? null : null };
}

// The Workbook details a task can carry (what is still empty is asked for when it is completed). Blank text means empty.
const WL_FIELDS = ['wlNature', 'wlAccount', 'wlProject', 'wlTools'] as const;
type WlInput = Partial<Record<(typeof WL_FIELDS)[number], string | null>>;
const clean = (v: string | null | undefined) => v?.trim() || null;

function wlColumns(data: WlInput) {
  const out: Record<string, string | null> = {};
  for (const f of WL_FIELDS) if (data[f] !== undefined) out[f] = clean(data[f]);
  return out;
}

// A nature, account or project typed in without being on the lists yet is added to them
async function learnWorkbookDetails(d: WlInput) {
  if (d.wlNature || d.wlAccount || d.wlProject || d.wlTools) {
    await learnOptions(prisma, { natureOfWork: d.wlNature, account: d.wlAccount, projectWork: d.wlProject, toolsTechSkills: d.wlTools });
  }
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
        dueDate: data.dueDate ? toDay(data.dueDate) : undefined,
        priority: data.priority || 'NONE',
        listId,
        important: data.important || false,
        myDay: data.myDay || false,
        myDayDate: data.myDay ? todayDay() : undefined,
        ...(data.startTime || data.endTime ? slotColumns(data.startTime ?? null, data.endTime ?? null, !!data.myDay) : {}),
        parentId: parent?.id ?? null,
        level: parent ? parent.level + 1 : 0,
        ticketKey,
        sortOrder,
        ...wlColumns(data),
        ...repeatColumns(data.repeatUnit ?? null, data.repeatEvery, data.repeatDays),
      },
    });
    return created.id;
  });
  await learnWorkbookDetails(data);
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
        dueDate: k.dueDate ? dayjs(k.dueDate).add(shiftDays, 'day').format('YYYY-MM-DD') : null,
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
  Object.assign(updateData, wlColumns(data));

  // Completing with details: what was asked for in the dialog is remembered on the task (so a repeating task's next
  // occurrence already has it). Blank answers never wipe what the task carried.
  const done = data.worklog;
  if (data.completed === true && done) {
    const answers: WlInput = { wlNature: done.natureOfWork, wlAccount: done.account, wlProject: done.projectWork, wlTools: done.toolsTechSkills };
    for (const f of WL_FIELDS) if (clean(answers[f])) updateData[f] = clean(answers[f]);
  }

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

  // A time slot (start, and an optional end) belongs to a task that is in My Day; leaving My Day clears it. A new slot, or adding
  // the task to My Day again, makes the reminder and missed e-mails due again.
  const inMyDayToday = existing.myDay && existing.myDayDate === todayDay();
  const myDayAfter = data.myDay !== undefined ? data.myDay : inMyDayToday;
  if (data.myDay !== undefined) {
    updateData.myDay = data.myDay;
    updateData.myDayDate = data.myDay ? todayDay() : null;
  }
  if (data.myDay === false) {
    Object.assign(updateData, slotColumns(null, null));
  } else if (data.startTime !== undefined || data.endTime !== undefined) {
    if (!myDayAfter) throw HttpError.badRequest('Add the task to My Day before giving it a time');
    const start = data.startTime !== undefined ? data.startTime : existing.startTime;
    const end = data.startTime === null ? null : data.endTime !== undefined ? data.endTime : existing.endTime; // no start, no end
    Object.assign(updateData, slotColumns(start, end));
  } else if (data.myDay === true && !inMyDayToday) {
    Object.assign(updateData, slotColumns(existing.startTime, existing.endTime)); // back in My Day on a new day: due again
  }

  if (data.dueDate !== undefined) {
    updateData.dueDate = data.dueDate ? toDay(data.dueDate) : null;
  }

  // Repeat rule: work out the rule the task will have after this update, and check it makes sense.
  const touchesRepeat = data.repeatUnit !== undefined || data.repeatEvery !== undefined || data.repeatDays !== undefined;
  const unitAfter = (data.repeatUnit !== undefined ? data.repeatUnit : (existing.repeatUnit as RepeatUnit | null)) ?? null;
  if (existing.level > 0 && unitAfter) throw HttpError.badRequest('Only a top-level task can repeat');
  const dueAfter = data.dueDate !== undefined ? (data.dueDate ? toDay(data.dueDate) : null) : existing.dueDate;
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
      const due = dueAfter;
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
          dueDate: nextDue,
          wlNature: ((updateData.wlNature as string | null | undefined) !== undefined ? (updateData.wlNature as string | null) : existing.wlNature),
          wlAccount: ((updateData.wlAccount as string | null | undefined) !== undefined ? (updateData.wlAccount as string | null) : existing.wlAccount),
          wlProject: ((updateData.wlProject as string | null | undefined) !== undefined ? (updateData.wlProject as string | null) : existing.wlProject),
          wlTools: ((updateData.wlTools as string | null | undefined) !== undefined ? (updateData.wlTools as string | null) : existing.wlTools),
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

  await learnWorkbookDetails({
    wlNature: updateData.wlNature as string | null | undefined,
    wlAccount: updateData.wlAccount as string | null | undefined,
    wlProject: updateData.wlProject as string | null | undefined,
  });
  if (completingNow) await logWorklog(task, done);
  for (const childId of closedChildIds) {
    const child = await getTaskById(childId);
    if (child) await logWorklog(child);
  }

  // The new occurrence rides along so the UI can say when the next one is due
  return nextTaskId ? { ...task, nextTask: await getTaskById(nextTaskId) } : task;
}

// One Worklog entry per completed item, whatever its level. The guard on sourceType + sourceId keeps a reopened and
// re-completed item from being logged twice. Nature, account, project and tools come from the item itself, else from the
// nearest task above it that has them; `details` (the completion dialog) adds the day, status, remarks and achievement.
async function logWorklog(task: NonNullable<Awaited<ReturnType<typeof getTaskById>>>, details?: CompletionDetails) {
  const sourceType = task.level === 0 ? 'TASK' : task.level === 1 ? 'SUBTASK' : 'STEP';
  const already = await prisma.worklogEntry.findFirst({ where: { sourceType, sourceId: task.id } });
  if (already) return;

  const above = await prisma.task.findMany({
    where: { id: { in: task.ancestors.map((a) => a.id) } },
    select: { id: true, wlNature: true, wlAccount: true, wlProject: true, wlTools: true },
  });
  const chain = [task, ...task.ancestors.map((a) => above.find((t) => t.id === a.id)).reverse()]; // nearest first
  const pick = (f: (typeof WL_FIELDS)[number]) => chain.map((t) => clean(t?.[f])).find(Boolean) ?? null;

  // Until a project is chosen, a sub-task is logged under its parent's title and a step under "parent > sub-task"
  const derivedProject =
    task.level === 0 ? null : task.level === 1 ? task.ancestors[0]?.title ?? '' : `${task.ancestors[0]?.title ?? ''} > ${task.ancestors[1]?.title ?? ''}`;

  const created = await createWorklogFromTask({
    sourceType,
    sourceId: task.id,
    title: task.title,
    derivedProject,
    priority: task.priority,
    completedAt: new Date(),
    details: {
      date: details?.date,
      status: details?.status,
      remarks: details?.remarks,
      achievement: details?.achievement,
      natureOfWork: pick('wlNature'),
      account: pick('wlAccount'),
      projectWork: pick('wlProject'),
      toolsTechSkills: pick('wlTools'),
    },
  });

  // A LeetCode item also fills the Streaks module for that day (habit ticked, problem added to the LeetCode log).
  // The item is already completed and logged, so a failure here must not undo that.
  try {
    await autoLogLeetCode(
      { title: task.title, note: task.note, project: pick('wlProject'), account: pick('wlAccount'), tools: pick('wlTools') },
      created.date ?? toDay(new Date()),
    );
  } catch (err) {
    console.error('LeetCode auto-log failed:', err);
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
  const today = todayDay();

  const [myDayCount, importantCount, plannedCount, allCount, lists] = await Promise.all([
    prisma.task.count({ where: { myDay: true, myDayDate: today, completed: false } }),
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

import prisma from '../../shared/db/prisma';
import { toDay } from '../../shared/utils/dateText';
import { CompletionDetails, CreateWorklogInput, UpdateWorklogInput, WorklogQuery } from './worklog.types';
import { buildDashboard, isoWeek, missingDetails, monthOf } from './worklog.engine';
import { ensureDefaults, learnOptions } from './worklogOptions.service';
import type { WorklogEntry } from '@prisma/client';

const dayOrNull = (v: string | null | undefined) => (v ? toDay(v) : null);

// Month, ISO week and the missing details are derived on every read, never stored
function decorate(e: WorklogEntry & { sourceTicketKey?: string | null }) {
  return { ...e, month: monthOf(e.date), week: isoWeek(e.date), missing: missingDetails(e) };
}

// Ticket id of the task each automatic row came from (null once that task is deleted)
async function withTicketKeys(entries: WorklogEntry[]) {
  const ids = [...new Set(entries.map((e) => e.sourceId).filter((i): i is number => i !== null))];
  const tasks = ids.length ? await prisma.task.findMany({ where: { id: { in: ids } }, select: { id: true, ticketKey: true } }) : [];
  const keyById = new Map(tasks.map((t) => [t.id, t.ticketKey]));
  return entries.map((e) =>
    decorate({ ...e, sourceTicketKey: e.sourceType !== 'MANUAL' && e.sourceId !== null ? keyById.get(e.sourceId) ?? null : null }),
  );
}

export async function getWorklogs(query: WorklogQuery) {
  const where: Record<string, unknown> = {};

  if (query.from || query.to) {
    where.date = {
      ...(query.from ? { gte: toDay(query.from) } : {}),
      ...(query.to ? { lte: toDay(query.to) } : {}),
    };
  }

  const entries = await prisma.worklogEntry.findMany({
    where,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  return withTicketKeys(entries);
}

export async function getWorklogById(id: number) {
  return prisma.worklogEntry.findUnique({ where: { id } });
}

const SEARCH_FIELDS = [
  'date',
  'natureOfWork',
  'account',
  'projectWork',
  'importantTasksFeatures',
  'toolsTechSkills',
  'remarks',
  'attachments',
  'status',
] as const;

// Search every text column of the whole log. Each word must appear somewhere in the row ("agentfield qa" finds rows that
// have both), in any column. Newest first, undated rows last.
export async function searchWorklogs(q: string, limit = 8) {
  const words = q.split(/\s+/).filter(Boolean).slice(0, 8);
  const where = { AND: words.map((w) => ({ OR: SEARCH_FIELDS.map((f) => ({ [f]: { contains: w } })) })) };
  const [total, rows] = await Promise.all([
    prisma.worklogEntry.count({ where }),
    prisma.worklogEntry.findMany({ where, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: limit }),
  ]);
  return { total, results: await withTicketKeys(rows) };
}

export async function getDashboard(month?: string, account?: string) {
  const entries = await prisma.worklogEntry.findMany({
    select: {
      id: true, date: true, natureOfWork: true, account: true, projectWork: true, importantTasksFeatures: true,
      toolsTechSkills: true, remarks: true, status: true, achievement: true,
    },
  });
  const result = buildDashboard(entries, { month, account });
  // The lists carry the entries themselves, so the page needs no second request
  const wanted = new Set([...result.recent, ...result.recentAchievements]);
  const full = wanted.size ? await prisma.worklogEntry.findMany({ where: { id: { in: [...wanted] } } }) : [];
  const byId = new Map((await withTicketKeys(full)).map((e) => [e.id, e]));
  return {
    ...result,
    recent: result.recent.map((id) => byId.get(id)).filter(Boolean),
    recentAchievements: result.recentAchievements.map((id) => byId.get(id)).filter(Boolean),
  };
}

export async function createWorklog(data: CreateWorklogInput) {
  await ensureDefaults();
  const created = await prisma.worklogEntry.create({
    data: {
      date: dayOrNull(data.date),
      natureOfWork: data.natureOfWork ?? null,
      account: data.account ?? null,
      projectWork: data.projectWork ?? null,
      importantTasksFeatures: data.importantTasksFeatures ?? null,
      toolsTechSkills: data.toolsTechSkills ?? null,
      remarks: data.remarks ?? null,
      attachments: data.attachments ?? null,
      priority: data.priority ?? 'NONE',
      rowColor: data.rowColor ?? null,
      status: data.status ?? null,
      achievement: data.achievement ?? false,
      sourceType: data.sourceType ?? 'MANUAL',
      sourceId: data.sourceId ?? null,
    },
  });
  await learnOptions(prisma, created);
  return created;
}

export async function updateWorklog(id: number, data: UpdateWorklogInput) {
  const updateData: Record<string, unknown> = {};

  if (data.date !== undefined) updateData.date = dayOrNull(data.date);
  if (data.natureOfWork !== undefined) updateData.natureOfWork = data.natureOfWork;
  if (data.account !== undefined) updateData.account = data.account;
  if (data.projectWork !== undefined) updateData.projectWork = data.projectWork;
  if (data.importantTasksFeatures !== undefined) updateData.importantTasksFeatures = data.importantTasksFeatures;
  if (data.toolsTechSkills !== undefined) updateData.toolsTechSkills = data.toolsTechSkills;
  if (data.remarks !== undefined) updateData.remarks = data.remarks;
  if (data.attachments !== undefined) updateData.attachments = data.attachments;
  if (data.priority !== undefined) updateData.priority = data.priority;
  if (data.rowColor !== undefined) updateData.rowColor = data.rowColor;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.achievement !== undefined) updateData.achievement = data.achievement;

  const updated = await prisma.worklogEntry.update({ where: { id }, data: updateData });
  await learnOptions(prisma, updated);
  return updated;
}

export async function deleteWorklog(id: number) {
  return prisma.worklogEntry.delete({ where: { id } });
}

// Called internally when a task, sub-task or step is completed. `details` are what the user filled in at that moment
// (or what the task already carried); anything still empty stays empty and shows up under "Incomplete" in the Workbook.
export async function createWorklogFromTask(params: {
  sourceType: 'TASK' | 'SUBTASK' | 'STEP';
  sourceId: number;
  title: string;
  derivedProject: string | null; // the parent's title, used while no project was chosen
  priority: string;
  completedAt: Date;
  details?: Partial<CompletionDetails>;
}) {
  await ensureDefaults();
  const d = params.details ?? {};
  const created = await prisma.worklogEntry.create({
    data: {
      date: d.date ? toDay(d.date) : toDay(params.completedAt),
      importantTasksFeatures: params.title,
      natureOfWork: d.natureOfWork?.trim() || null,
      account: d.account?.trim() || null,
      projectWork: d.projectWork?.trim() || params.derivedProject,
      toolsTechSkills: d.toolsTechSkills?.trim() || null,
      status: d.status?.trim() || 'Completed',
      remarks: d.remarks?.trim() || null,
      achievement: d.achievement ?? false,
      priority: params.priority,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
    },
  });
  // only a project the user chose is added to the lists, never the parent task's title used as a stand-in
  await learnOptions(prisma, { ...created, projectWork: d.projectWork?.trim() || null });
  return created;
}

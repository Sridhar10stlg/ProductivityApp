import { splitNewAndDuplicate, normText } from '../../shared/utils/dedupe';
import * as XLSX from 'xlsx';
import prisma from '../../shared/db/prisma';
import { nextTicketKey } from './task.service';
import { defaultPrefix } from './taskList.service';
import dayjs from 'dayjs';
import { REPEAT_UNITS, RepeatUnit, parseRepeatDays } from './recurrence';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { HttpError } from '../../shared/utils/httpError';

dayjs.extend(customParseFormat);

// ─── Types ──────────────────────────────────────────

// A task, or one of its sub-tasks (and their steps) in the same shape: `subtasks` holds the next level down.
interface ParsedTask {
  title: string;
  completed: boolean;
  important?: boolean;
  dueDate?: string | null;
  note?: string | null;
  priority?: string;
  subtasks: ParsedTask[];
  repeatUnit?: RepeatUnit | null;
  repeatEvery?: number;
  repeatDays?: string | null;
  ticket?: string; // Excel/CSV only: this row's ticket id in the file, so other rows can name it as their parent
  parentTicket?: string;
}

const PRIORITIES = ['NONE', 'LOW', 'MEDIUM', 'HIGH'];
const readPriority = (v: unknown) => (PRIORITIES.includes(String(v ?? '').toUpperCase()) ? String(v).toUpperCase() : 'NONE');

// Yes/No, true/false and 1/0 cells all work ("No" must not count as true)
const truthy = (v: unknown) => v === true || ['yes', 'true', '1', 'y'].includes(String(v ?? '').trim().toLowerCase());

// Rows that name a parent (the Parent column holds the parent's Ticket id from the same file) are nested under it; the
// rest are top-level. Files without Ticket and Parent columns come out exactly as before.
function nestRows(rows: ParsedTask[]): ParsedTask[] {
  const byTicket = new Map(rows.filter((r) => r.ticket).map((r) => [r.ticket as string, r]));
  const top: ParsedTask[] = [];
  for (const r of rows) {
    const parent = r.parentTicket ? byTicket.get(r.parentTicket) : undefined;
    if (parent && parent !== r) parent.subtasks.push(r);
    else top.push(r);
  }
  return top;
}

// Repeat settings from a file row. Anything unrecognised means "does not repeat"; a repeat without a due date is dropped
// (a repeating task needs one).
function readRepeat(unit: unknown, every: unknown, days: unknown, dueDate: string | null) {
  const u = String(unit ?? '').toUpperCase() as RepeatUnit;
  if (!dueDate || !REPEAT_UNITS.includes(u)) return {};
  const n = Math.min(99, Math.max(1, parseInt(String(every ?? '1'), 10) || 1));
  return { repeatUnit: u, repeatEvery: n, repeatDays: u === 'WEEKLY' ? parseRepeatDays(days ? String(days) : null)?.join(',') ?? null : null };
}

interface ImportResult {
  tasksImported: number;
  tasksSkipped: number;
  subtasksImported: number;
  listName: string;
}

// ─── PDF Parsing (Microsoft To Do print format) ─────
// Text structure from pdf-parse v1:
//   "K\n<task title>" = active task
//   "O\n<task title>" = completed task (in Completed section)
//   "ÿ\n<subtask title>" = completed subtask
//   "þ\n<subtask title>" = incomplete subtask
//   "Խ" = important star
//   "X of Y" = subtask count (skip)
//   "∙" = separator dot (skip)
//   Date lines: "Fri, 13Feb" or "Mon, 8Sep, 2025"

function parseMsToDoText(text: string): ParsedTask[] {
  const tasks: ParsedTask[] = [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  let currentTask: ParsedTask | null = null;
  let inCompleted = false;
  let expectTaskTitle = false;
  let expectSubtaskTitle: 'completed' | 'incomplete' | null = null;
  let lastMultiLinePart: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip page headers: "Tasks" alone or with date
    if (line === 'Tasks') continue;
    if (/^\d{1,2}\s+\w+\s+\d{4}$/.test(line)) continue; // "15 February 2026"

    // Skip page footers
    if (line.startsWith('Printed with Microsoft To Do')) continue;
    if (/^\d+\/\d+$/.test(line)) continue;

    // Detect "Completed" section header
    if (line === 'Completed') {
      if (currentTask) { tasks.push(currentTask); currentTask = null; }
      inCompleted = true;
      continue;
    }

    // If we're expecting a subtask title from previous ÿ or þ marker
    if (expectSubtaskTitle) {
      if (currentTask && line.length > 0) {
        currentTask.subtasks.push({
          title: line,
          completed: expectSubtaskTitle === 'completed',
          subtasks: [],
        });
      }
      expectSubtaskTitle = null;
      continue;
    }

    // If we're expecting a task title from previous K or O marker
    if (expectTaskTitle) {
      // The next non-metadata line is the task title
      if (currentTask) { tasks.push(currentTask); }
      currentTask = {
        title: line,
        completed: inCompleted,
        important: false,
        dueDate: null,
        subtasks: [],
      };
      expectTaskTitle = false;
      lastMultiLinePart = line;
      continue;
    }

    // Task markers: K = active circle, O = completed circle
    if (line === 'K') {
      expectTaskTitle = true;
      continue;
    }
    if (line === 'O') {
      expectTaskTitle = true;
      continue;
    }

    // Subtask markers
    if (line === 'ÿ') { expectSubtaskTitle = 'completed'; continue; }
    if (line === 'þ') { expectSubtaskTitle = 'incomplete'; continue; }

    // Important marker
    if (line === 'Խ' || line === '★') {
      if (currentTask) currentTask.important = true;
      continue;
    }

    // Skip metadata
    if (line === 'Note') continue;
    if (line === '∙') continue;
    if (/^\d+\s+of\s+\d+$/.test(line)) continue;

    // Date lines: "Fri, 13Feb" or "Mon, 8Sep, 2025" or "Thu, 12Feb"
    // Also handles "Sun, 1Feb" "Sat, 24Jan" "Wed, 28Jan" etc.
    const dateMatch = line.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s*\d{1,2}\s*\w+/i);
    if (dateMatch) {
      if (currentTask) {
        currentTask.dueDate = parseDueDateStr(line);
      }
      continue;
    }

    // Multi-line task title continuation (e.g., title wrapping across lines)
    // If the previous line set a task and this line doesn't match any pattern,
    // it might be a continuation of the title
    if (currentTask && lastMultiLinePart && !line.match(/^[KO]$/) && line.length > 0) {
      // Check if this looks like continuation (not a marker, not a date, etc.)
      // Only if there's no clear pattern match
      const looksLikeContinuation = !line.match(/^(ÿ|þ|Խ|★|∙|Note|Completed|Tasks)$/) &&
        !line.match(/^\d+\s+of\s+\d+$/) &&
        !line.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun),/i) &&
        !line.match(/^\d{1,2}\s+\w+\s+\d{4}$/) &&
        !line.startsWith('Printed with');

      if (looksLikeContinuation) {
        // Append to current task title
        currentTask.title += ' ' + line;
        lastMultiLinePart = null; // Only allow one continuation
        continue;
      }
    }

    lastMultiLinePart = null;
  }

  // Push last task
  if (currentTask) {
    tasks.push(currentTask);
  }

  return tasks;
}

function parseDueDateStr(dateStr: string): string | null {
  const cleaned = dateStr.replace(/[☼🔄Խ★]/g, '').trim();

  const formats = [
    'ddd, D MMM, YYYY', 'ddd, D MMM YYYY', 'ddd, D MMM',
    'ddd, DD MMM, YYYY', 'ddd, DD MMM YYYY', 'ddd, DD MMM',
    'D MMM, YYYY', 'D MMM YYYY', 'D MMM',
  ];

  // Try as-is
  for (const fmt of formats) {
    const parsed = dayjs(cleaned, fmt);
    if (parsed.isValid()) {
      if (!cleaned.match(/\d{4}/)) return parsed.year(2025).format('YYYY-MM-DD');
      return parsed.format('YYYY-MM-DD');
    }
  }

  // PDF text often has no space between day and month: "13Feb" -> "13 Feb"
  const fixed = cleaned.replace(
    /(\d{1,2})(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/gi,
    '$1 $2',
  );
  for (const fmt of formats) {
    const parsed = dayjs(fixed, fmt);
    if (parsed.isValid()) {
      if (!fixed.match(/\d{4}/)) return parsed.year(2025).format('YYYY-MM-DD');
      return parsed.format('YYYY-MM-DD');
    }
  }

  return null;
}

// ─── Excel Parsing ──────────────────────────────────

function parseExcelTasks(buffer: Buffer): ParsedTask[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return nestRows(rows.map((row) => {
    const dueDate = row['Due Date'] || row['dueDate'] || row['due_date'] ? String(row['Due Date'] || row['dueDate'] || row['due_date']) : null;
    return {
      title: String(row['Title'] || row['title'] || row['Task'] || row['task'] || ''),
      completed: truthy(row['Completed'] || row['completed'] || row['Done'] || row['done']),
      important: truthy(row['Important'] || row['important'] || row['Starred'] || row['starred']),
      dueDate,
      note: row['Note'] ? String(row['Note']) : null,
      priority: readPriority(row['Priority']),
      subtasks: [],
      ticket: row['Ticket'] ? String(row['Ticket']) : undefined,
      parentTicket: row['Parent'] ? String(row['Parent']) : undefined,
      ...readRepeat(row['Repeat Unit'], row['Repeat Every'], row['Repeat Days'], dueDate),
    };
  }).filter((t) => t.title.trim().length > 0));
}

// ─── JSON Parsing ───────────────────────────────────

function parseJsonItem(item: Record<string, unknown>, level: number): ParsedTask {
  const dueDate = item.dueDate ? String(item.dueDate) : null;
  // Sub-tasks are `subtasks`; the steps inside a sub-task are `steps` (or `subtasks` again). Nothing nests below a step.
  const kids = level >= 2 ? [] : Array.isArray(item.subtasks) ? item.subtasks : Array.isArray(item.steps) ? item.steps : [];
  return {
    title: String(item.title || ''),
    completed: Boolean(item.completed),
    important: Boolean(item.important),
    dueDate,
    note: item.note ? String(item.note) : null,
    priority: readPriority(item.priority),
    subtasks: (kids as Record<string, unknown>[]).map((k) => parseJsonItem(k, level + 1)).filter((t) => t.title.trim().length > 0),
    ...(level === 0 ? readRepeat(item.repeatUnit, item.repeatEvery, item.repeatDays, dueDate) : {}),
  };
}

function parseJsonTasks(buffer: Buffer): ParsedTask[] {
  const data = JSON.parse(buffer.toString('utf8'));
  const items = Array.isArray(data) ? data : data.tasks || data.items || [];
  return items.map((item: Record<string, unknown>) => parseJsonItem(item, 0)).filter((t: ParsedTask) => t.title.trim().length > 0);
}

// ─── CSV Parsing ────────────────────────────────────

function parseCsvTasks(buffer: Buffer): ParsedTask[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  return nestRows(rows.map((row) => {
    const dueDate = row['Due Date'] || row['dueDate'] ? String(row['Due Date'] || row['dueDate']) : null;
    return {
      title: String(row['Title'] || row['title'] || row['Task'] || row['task'] || ''),
      completed: truthy(row['Completed'] || row['completed'] || row['Done'] || row['done']),
      important: truthy(row['Important'] || row['important']),
      dueDate,
      note: row['Note'] ? String(row['Note']) : null,
      priority: readPriority(row['Priority']),
      subtasks: [],
      ticket: row['Ticket'] ? String(row['Ticket']) : undefined,
      parentTicket: row['Parent'] ? String(row['Parent']) : undefined,
      ...readRepeat(row['Repeat Unit'], row['Repeat Every'], row['Repeat Days'], dueDate),
    };
  }).filter((t) => t.title.trim().length > 0));
}

// ─── Import ─────────────────────────────────────────

export async function importTasks(
  buffer: Buffer,
  format: 'pdf' | 'xlsx' | 'json' | 'csv',
  listId?: number,
  listName?: string,
): Promise<ImportResult> {
  let parsed: ParsedTask[] = [];

  switch (format) {
    case 'pdf': {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const pdfParse = require('pdf-parse') as (buf: Buffer) => Promise<{ text: string }>;
      const pdfData = await pdfParse(buffer);
      parsed = parseMsToDoText(pdfData.text);
      break;
    }
    case 'xlsx':
      parsed = parseExcelTasks(buffer);
      break;
    case 'json':
      parsed = parseJsonTasks(buffer);
      break;
    case 'csv':
      parsed = parseCsvTasks(buffer);
      break;
  }

  if (parsed.length === 0) {
    throw HttpError.badRequest('No tasks found in the uploaded file');
  }

  // Determine target list
  let targetListId: number;
  const targetListName = listName || 'Imported Tasks';

  if (listId) {
    targetListId = listId;
  } else {
    // Reuse a list with this name so importing the same file again lands in the same list.
    const sameName = (await prisma.taskList.findMany()).find(
      (l) => l.name.toLowerCase() === targetListName.toLowerCase()
    );
    if (sameName) {
      targetListId = sameName.id;
    } else {
      const newList = await prisma.taskList.create({
        data: { name: targetListName, icon: 'FileDownload', color: '#1976d2', keyPrefix: defaultPrefix(targetListName) },
      });
      targetListId = newList.id;
    }
  }

  // Skip tasks whose title is already in the list. Counted, so two same-titled tasks in the file
  // are only skipped as often as the list already holds them.
  const existingTasks = await prisma.task.findMany({ where: { listId: targetListId }, select: { title: true } });
  const { fresh: newTasks, duplicates: tasksSkipped } = splitNewAndDuplicate(
    parsed,
    existingTasks.map((t) => normText(t.title)),
    (t) => normText(t.title)
  );

  let tasksImported = 0;
  let subtasksImported = 0;

  // Each task is created with its whole tree (sub-tasks, then their steps) in one transaction, each item with a fresh ticket id.
  // Everything below a task lives in the task's list; nothing nests below a step.
  type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
  const createTree = async (tx: Tx, t: ParsedTask, parentId: number | null, level: number, sortOrder: number): Promise<number> => {
    const created = await tx.task.create({
      data: {
        title: t.title,
        note: t.note ?? null,
        completed: t.completed,
        completedAt: t.completed ? new Date() : null,
        important: t.important ?? false,
        dueDate: t.dueDate ? new Date(t.dueDate) : null,
        priority: t.priority ?? 'NONE',
        repeatUnit: level === 0 ? t.repeatUnit ?? null : null,
        repeatEvery: level === 0 ? t.repeatEvery ?? 1 : 1,
        repeatDays: level === 0 ? t.repeatDays ?? null : null,
        sortOrder,
        listId: targetListId,
        parentId,
        level,
        ticketKey: await nextTicketKey(tx, targetListId),
      },
    });
    if (level < 2) {
      for (const [i, child] of t.subtasks.entries()) await createTree(tx, child, created.id, level + 1, i);
    }
    return created.id;
  };

  for (const task of newTasks) {
    let below = 0;
    await prisma.$transaction(
      async (tx) => {
        const rootId = await createTree(tx, task, null, 0, 0);
        below = await tx.task.count({ where: { OR: [{ parentId: rootId }, { parent: { parentId: rootId } }] } });
      },
      { timeout: 60000, maxWait: 10000 }
    );
    tasksImported++;
    subtasksImported += below;
  }

  const list = await prisma.taskList.findUnique({ where: { id: targetListId } });

  return {
    tasksImported,
    tasksSkipped,
    subtasksImported,
    listName: list?.name || targetListName,
  };
}

// ─── Export ─────────────────────────────────────────

const LEVEL_NAME = ['Task', 'Sub-task', 'Step'];

async function getExportData(listId?: number) {
  const where: Record<string, unknown> = {};
  if (listId) where.listId = listId;

  return prisma.task.findMany({
    where,
    include: { list: true, parent: { select: { ticketKey: true } } },
    orderBy: [{ completed: 'asc' }, { createdAt: 'desc' }],
  });
}

type ExportItem = Awaited<ReturnType<typeof getExportData>>[number];

// Children of every item, in sort order
function childrenOf(items: ExportItem[]) {
  const map = new Map<number, ExportItem[]>();
  for (const t of items) {
    if (t.parentId === null) continue;
    map.set(t.parentId, [...(map.get(t.parentId) ?? []), t]);
  }
  for (const list of map.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  return map;
}

// Every item in one flat list, each task followed by its sub-tasks and their steps
function flatten(items: ExportItem[]): ExportItem[] {
  const kids = childrenOf(items);
  const out: ExportItem[] = [];
  const walk = (t: ExportItem) => {
    out.push(t);
    for (const k of kids.get(t.id) ?? []) walk(k);
  };
  for (const t of items.filter((i) => i.parentId === null)) walk(t);
  return out;
}

// One row per task, sub-task and step. Ticket and Parent let an import put the hierarchy back together.
function toRow(task: ExportItem) {
  return {
    'Ticket': task.ticketKey,
    'Level': LEVEL_NAME[task.level] ?? 'Task',
    'Parent': task.parent?.ticketKey ?? '',
    'Title': task.title,
    'Completed': task.completed ? 'Yes' : 'No',
    'Important': task.important ? 'Yes' : 'No',
    'Priority': task.priority,
    'Due Date': task.dueDate ? dayjs(task.dueDate).format('YYYY-MM-DD') : '',
    'Repeat Unit': task.repeatUnit || '',
    'Repeat Every': task.repeatUnit ? task.repeatEvery : '',
    'Repeat Days': task.repeatDays || '',
    'List': task.list?.name || '',
    'Note': task.note || '',
    'Created': dayjs(task.createdAt).format('YYYY-MM-DD HH:mm'),
  };
}

export async function exportToExcel(listId?: number): Promise<Buffer> {
  const tasks = flatten(await getExportData(listId));

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(tasks.map(toRow));
  sheet['!cols'] = [
    { wch: 10 }, { wch: 9 }, { wch: 10 }, { wch: 50 }, { wch: 10 }, { wch: 10 }, { wch: 8 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 30 }, { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(workbook, sheet, 'Tasks');

  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
}

export async function exportToJson(listId?: number): Promise<string> {
  const items = await getExportData(listId);
  const kids = childrenOf(items);

  // Tasks nest their sub-tasks (`subtasks`), and a sub-task nests its steps (`steps`)
  const node = (task: ExportItem): Record<string, unknown> => {
    const below = (kids.get(task.id) ?? []).map(node);
    return {
      ticket: task.ticketKey,
      title: task.title,
      completed: task.completed,
      important: task.important,
      priority: task.priority,
      dueDate: task.dueDate ? dayjs(task.dueDate).format('YYYY-MM-DD') : null,
      ...(task.level === 0 ? { repeatUnit: task.repeatUnit, repeatEvery: task.repeatEvery, repeatDays: task.repeatDays } : {}),
      list: task.list?.name || '',
      note: task.note,
      ...(task.level === 0 ? { subtasks: below } : task.level === 1 ? { steps: below } : {}),
      createdAt: dayjs(task.createdAt).format('YYYY-MM-DD HH:mm'),
    };
  };

  return JSON.stringify({ tasks: items.filter((t) => t.parentId === null).map(node) }, null, 2);
}

export async function exportToCsv(listId?: number): Promise<Buffer> {
  const tasks = flatten(await getExportData(listId));

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(tasks.map(toRow));
  XLSX.utils.book_append_sheet(workbook, sheet, 'Tasks');

  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'csv' }));
}

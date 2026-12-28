import { normText } from '../../shared/utils/dedupe';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { Prisma, WorklogEntry } from '@prisma/client';
import { toDay } from '../../shared/utils/dateText';
import { HttpError } from '../../shared/utils/httpError';
import { greenRowNumbers } from '../../shared/utils/xlsxFills';
import prisma from '../../shared/db/prisma';
import { isoWeek, monthOf } from './worklog.engine';
import { ensureDefaults } from './worklogOptions.service';

const db = prisma;

// ─── Column headers: the layout of the original workbook, then the extras this app adds ───

const HEADERS = [
  'Date',
  'Nature of Work',
  'Account',
  'Project/Work',
  'Important Tasks/Features',
  'Tools/Technology/Skills',
  'Remarks',
  'Attachments',
  'Status',
  'Month',
  'Week',
  'Priority',
  'Achievement',
  'Row Color',
];

// ─── Export ──────────────────────────────────────────

export interface ExportFilter {
  from?: string;
  to?: string;
  q?: string;
  priority?: string;
  account?: string;
  noAccount?: boolean;
  nature?: string;
  status?: string;
  achievement?: boolean; // only achievements
  incomplete?: boolean; // only rows that still miss nature, account, project or status
}

const TEXT_FIELDS = ['date', 'natureOfWork', 'account', 'projectWork', 'importantTasksFeatures', 'toolsTechSkills', 'remarks', 'attachments', 'status'] as const;

// Same rules as the grid's filters, so "export what I see" matches the screen
async function getExportData(f: ExportFilter = {}) {
  const where: Record<string, unknown> = {};
  if (f.from || f.to) {
    where.date = {
      ...(f.from ? { gte: toDay(f.from) } : {}),
      ...(f.to ? { lte: toDay(f.to) } : {}),
    };
  }
  if (f.priority) where.priority = f.priority;
  if (f.noAccount) where.account = null;
  else if (f.account) where.account = f.account;
  if (f.nature) where.natureOfWork = f.nature;
  if (f.status) where.status = f.status;
  if (f.achievement) where.achievement = true;

  let entries = await db.worklogEntry.findMany({
    where,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  if (f.incomplete) entries = entries.filter((e) => !e.natureOfWork || !e.account || !e.projectWork || !e.status);
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return entries;
  return entries.filter((e) => {
    const text = TEXT_FIELDS.map((k) => e[k] ?? '').join(' \u0001 ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

function entriesToRows(entries: WorklogEntry[]) {
  return entries.map((e) => ({
    'Date': e.date ?? '',
    'Nature of Work': e.natureOfWork || '',
    'Account': e.account || '',
    'Project/Work': e.projectWork || '',
    'Important Tasks/Features': e.importantTasksFeatures || '',
    'Tools/Technology/Skills': e.toolsTechSkills || '',
    'Remarks': e.remarks || '',
    'Attachments': e.attachments || '',
    'Status': e.status || '',
    'Month': monthOf(e.date) ?? '',
    'Week': isoWeek(e.date) ?? '',
    'Priority': e.priority || 'NONE',
    'Achievement': e.achievement ? 'Yes' : '',
    'Row Color': e.rowColor || '',
  }));
}

// The dropdown lists in the layout of the original workbook's Lists sheet: Nature of Work in column A, Account in C,
// Status in E, then one column of projects for each account (header = the account).
async function listsSheet() {
  const options = await db.worklogOption.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  const of = (kind: string) => options.filter((o) => o.kind === kind);
  const accounts = of('ACCOUNT');
  const grid: (string | null)[][] = [];
  const put = (col: number, header: string, values: string[]) => {
    (grid[0] ??= [])[col] = header;
    values.forEach((v, i) => ((grid[i + 1] ??= [])[col] = v));
  };
  put(0, 'Nature of Work', of('NATURE').map((o) => o.value));
  put(2, 'Account', accounts.map((o) => o.value));
  put(4, 'Status', of('STATUS').map((o) => o.value));
  accounts.forEach((a, i) => put(6 + i, a.value, of('PROJECT').filter((p) => p.parentId === a.id).map((p) => p.value)));
  const width = Math.max(...grid.map((r) => r?.length ?? 0), 1);
  return XLSX.utils.aoa_to_sheet(grid.map((r) => Array.from({ length: width }, (_, i) => r?.[i] ?? null)));
}

export async function exportToExcel(f?: ExportFilter): Promise<Buffer> {
  const entries = await getExportData(f);
  const rows = entriesToRows(entries);

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows, { header: HEADERS });

  sheet['!cols'] = [
    { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 24 }, { wch: 40 }, { wch: 26 },
    { wch: 40 }, { wch: 24 }, { wch: 12 }, { wch: 9 }, { wch: 6 }, { wch: 9 }, { wch: 11 }, { wch: 9 },
  ];

  XLSX.utils.book_append_sheet(workbook, sheet, 'Workbook');
  XLSX.utils.book_append_sheet(workbook, await listsSheet(), 'Lists');
  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
}

export async function exportToJson(f?: ExportFilter): Promise<string> {
  const entries = await getExportData(f);
  const rows = entriesToRows(entries);
  const options = await db.worklogOption.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
  const names = (kind: string) => options.filter((o) => o.kind === kind).map((o) => o.value);
  const projects: Record<string, string[]> = {};
  for (const a of options.filter((o) => o.kind === 'ACCOUNT')) {
    projects[a.value] = options.filter((o) => o.kind === 'PROJECT' && o.parentId === a.id).map((o) => o.value);
  }
  return JSON.stringify({ worklog: rows, lists: { natures: names('NATURE'), accounts: names('ACCOUNT'), statuses: names('STATUS'), projects } }, null, 2);
}

export async function exportToCsv(f?: ExportFilter): Promise<Buffer> {
  const entries = await getExportData(f);
  const rows = entriesToRows(entries);

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(rows, { header: HEADERS });
  XLSX.utils.book_append_sheet(workbook, sheet, 'Worklog');
  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'csv' }));
}

// ─── Import ──────────────────────────────────────────

interface ParsedEntry {
  date: string | null;
  natureOfWork: string | null;
  account: string | null;
  projectWork: string | null;
  importantTasksFeatures: string | null;
  toolsTechSkills: string | null;
  priority: string;
  remarks: string | null;
  attachments: string | null;
  rowColor: string | null;
  status: string | null;
  achievement: boolean;
}

interface ParsedLists {
  natures: string[];
  accounts: string[];
  statuses: string[];
  projects: Map<string, string[]>; // account -> projects
}

interface Parsed {
  entries: ParsedEntry[];
  lists: ParsedLists;
}

// Header text -> field: ignores case, spaces and punctuation ("Project / Work", "Project/Work" and "projectWork" are one)
const FIELD_BY_HEADER: Record<string, keyof ParsedEntry> = {
  date: 'date',
  natureofwork: 'natureOfWork',
  account: 'account',
  projectwork: 'projectWork',
  project: 'projectWork',
  importanttasksfeatures: 'importantTasksFeatures',
  tasks: 'importantTasksFeatures',
  toolstechnologyskills: 'toolsTechSkills',
  toolstechskills: 'toolsTechSkills',
  tools: 'toolsTechSkills',
  remarks: 'remarks',
  attachments: 'attachments',
  status: 'status',
  priority: 'priority',
  achievement: 'achievement',
  achievements: 'achievement',
  rowcolor: 'rowColor',
  rowcolour: 'rowColor',
};
const headerKey = (h: unknown) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const t = (v instanceof Date ? dayjs(v).format('YYYY-MM-DD') : String(v)).trim();
  return t || null;
};

// A date cell: an Excel serial number, a Date, or text ("2026-05-18", "18 May 2026"). Anything unreadable is "no date".
export function toDayOrNull(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 1) return null;
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10); // Excel's day 0 is 1899-12-30
  }
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : dayjs(v).format('YYYY-MM-DD');
  const s = String(v).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const d = dayjs(s);
  return d.isValid() ? d.format('YYYY-MM-DD') : null;
}

const truthy = (v: unknown) => /^(yes|y|true|1|x|achievement|★|✓)$/i.test(String(v ?? '').trim());

function entryFromRecord(rec: Record<string, unknown>, highlighted: boolean): ParsedEntry | null {
  const r: Partial<Record<keyof ParsedEntry, unknown>> = {};
  for (const [k, v] of Object.entries(rec)) {
    const field = FIELD_BY_HEADER[headerKey(k)];
    if (field && r[field] === undefined) r[field] = v;
  }
  const colorRaw = String(r.rowColor ?? '').toLowerCase().trim();
  const priorityRaw = String(r.priority ?? 'NONE').toUpperCase().trim();
  const entry: ParsedEntry = {
    date: toDayOrNull(r.date),
    natureOfWork: text(r.natureOfWork),
    account: text(r.account),
    projectWork: text(r.projectWork),
    importantTasksFeatures: text(r.importantTasksFeatures),
    toolsTechSkills: text(r.toolsTechSkills),
    priority: ['NONE', 'LOW', 'MEDIUM', 'HIGH'].includes(priorityRaw) ? priorityRaw : 'NONE',
    remarks: text(r.remarks),
    attachments: text(r.attachments),
    rowColor: ['gold', 'red'].includes(colorRaw) ? colorRaw : null,
    status: text(r.status),
    // "green" was the old way of marking an achievement
    achievement: highlighted || truthy(r.achievement) || colorRaw === 'green',
  };
  // a completely empty line of the sheet is not an entry; a row with only a day is kept (it may be a day to fill in later)
  const hasContent = [entry.date, entry.natureOfWork, entry.account, entry.projectWork, entry.importantTasksFeatures, entry.toolsTechSkills, entry.remarks, entry.attachments, entry.status].some(Boolean);
  return hasContent ? entry : null;
}

const emptyLists = (): ParsedLists => ({ natures: [], accounts: [], statuses: [], projects: new Map() });

// The Lists sheet of the workbook: Nature of Work / Account / Status columns, then one column of projects per account
function parseListsSheet(sheet: XLSX.WorkSheet): ParsedLists {
  const lists = emptyLists();
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true });
  const headerRow = grid.findIndex((row) => row.some((c) => headerKey(c) === 'natureofwork') && row.some((c) => headerKey(c) === 'account'));
  if (headerRow < 0) return lists;
  const header = grid[headerRow];
  const column = (c: number) => {
    const out: string[] = [];
    for (let r = headerRow + 1; r < grid.length; r++) {
      const v = text(grid[r]?.[c]);
      if (v) out.push(v);
      else if (out.length > 0) break; // a list ends at its first gap
    }
    return out;
  };
  const natureCol = header.findIndex((c) => headerKey(c) === 'natureofwork');
  const accountCol = header.findIndex((c) => headerKey(c) === 'account');
  const statusCol = header.findIndex((c) => headerKey(c) === 'status');
  lists.natures = column(natureCol);
  lists.accounts = column(accountCol);
  if (statusCol >= 0) lists.statuses = column(statusCol);
  // Project columns are the ones headed by an account name; the workbook's own helper lists ("... options") are skipped
  header.forEach((h, c) => {
    const name = text(h);
    if (!name || c === natureCol || c === accountCol || c === statusCol) return;
    if (/options?$/i.test(name)) return;
    if (!lists.accounts.some((a) => a.toLowerCase() === name.toLowerCase())) return;
    lists.projects.set(name, column(c));
  });
  return lists;
}

function parseExcel(buffer: Buffer): Parsed {
  const workbook = XLSX.read(buffer, { type: 'buffer' }); // raw cells: dates stay Excel day numbers, so no time zone can move a day
  const pick = (n: string) => workbook.SheetNames.find((s) => s.toLowerCase() === n);
  const logName = pick('workbook') ?? pick('worklog') ?? workbook.SheetNames[0];
  const sheet = workbook.Sheets[logName];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true });
  const startRow = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1').s.r; // 0-based sheet row of grid[0]

  // the header is the first row that names at least three known columns
  const headerIdx = grid.findIndex((row) => row.filter((c) => FIELD_BY_HEADER[headerKey(c)]).length >= 3);
  if (headerIdx < 0) throw HttpError.badRequest('No header row found. The sheet needs columns such as Date, Nature of Work, Account and Important Tasks/Features.');
  const header = grid[headerIdx];

  const green = greenRowNumbers(buffer, logName);
  const entries: ParsedEntry[] = [];
  for (let i = headerIdx + 1; i < grid.length; i++) {
    const rec: Record<string, unknown> = {};
    header.forEach((h, c) => {
      const k = text(h);
      if (k && grid[i]?.[c] !== null && grid[i]?.[c] !== undefined) rec[k] = grid[i][c];
    });
    const sheetRowNumber = startRow + i + 1;
    const entry = entryFromRecord(rec, green.has(sheetRowNumber));
    if (entry) entries.push(entry);
  }

  const listsName = pick('lists');
  return { entries, lists: listsName ? parseListsSheet(workbook.Sheets[listsName]) : emptyLists() };
}

function parseCsv(buffer: Buffer): Parsed {
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: true });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
  return { entries: rows.map((r) => entryFromRecord(r, false)).filter((e): e is ParsedEntry => !!e), lists: emptyLists() };
}

function parseJson(buffer: Buffer): Parsed {
  const data = JSON.parse(buffer.toString('utf8'));
  const items: Record<string, unknown>[] = Array.isArray(data) ? data : data.worklog || data.entries || data.items || [];
  const lists = emptyLists();
  const l = !Array.isArray(data) && data.lists ? data.lists : null;
  if (l) {
    const strings = (v: unknown) => (Array.isArray(v) ? v.map(text).filter((s): s is string => !!s) : []);
    lists.natures = strings(l.natures);
    lists.accounts = strings(l.accounts);
    lists.statuses = strings(l.statuses);
    for (const [account, projects] of Object.entries(l.projects ?? {})) lists.projects.set(account, strings(projects));
  }
  return { entries: items.map((r) => entryFromRecord(r, false)).filter((e): e is ParsedEntry => !!e), lists };
}

export interface WorklogImportResult {
  imported: number;
  duplicates: number; // rows already in the Workbook
  merged: number; // of those, rows that gained a status or the achievement mark from the file
  undated: number; // imported rows that have no date
  achievements: number; // imported or merged rows marked as achievements
  optionsAdded: { natures: number; accounts: number; statuses: number; projects: number };
  preview: boolean;
}

// Thrown to roll a preview back: the preview runs the real import, so what it shows is what the import will do
class PreviewDone extends Error {
  constructor(public result: WorklogImportResult) {
    super('preview');
  }
}

type Tx = Prisma.TransactionClient;

// Adds every nature, account, status and (account, project) pair from the file that the lists do not have yet
async function addOptions(tx: Tx, parsed: Parsed): Promise<WorklogImportResult['optionsAdded']> {
  const added = { natures: 0, accounts: 0, statuses: 0, projects: 0 };
  const existing = await tx.worklogOption.findMany();
  const find = (kind: string, value: string, parentId: number | null) =>
    existing.find((o) => o.kind === kind && o.parentId === parentId && o.value.toLowerCase() === value.toLowerCase());
  const add = async (kind: string, value: string, parentId: number | null = null) => {
    const found = find(kind, value, parentId);
    if (found) return found;
    const siblings = existing.filter((o) => o.kind === kind && o.parentId === parentId);
    const row = await tx.worklogOption.create({ data: { kind, value, parentId, sortOrder: Math.max(0, ...siblings.map((s) => s.sortOrder)) + 1 } });
    existing.push(row);
    if (kind === 'NATURE') added.natures++;
    else if (kind === 'ACCOUNT') added.accounts++;
    else if (kind === 'STATUS') added.statuses++;
    else added.projects++;
    return row;
  };

  // the file's own lists first (they carry the intended order), then whatever the rows use
  for (const v of parsed.lists.natures) await add('NATURE', v);
  for (const v of parsed.lists.accounts) await add('ACCOUNT', v);
  for (const v of parsed.lists.statuses) await add('STATUS', v);
  for (const [account, projects] of parsed.lists.projects) {
    const a = await add('ACCOUNT', account);
    for (const p of projects) await add('PROJECT', p, a.id);
  }
  for (const e of parsed.entries) {
    if (e.natureOfWork) await add('NATURE', e.natureOfWork);
    if (e.status) await add('STATUS', e.status);
    if (e.account) {
      const a = await add('ACCOUNT', e.account);
      if (e.projectWork) await add('PROJECT', e.projectWork, a.id);
    }
  }
  return added;
}

export async function importWorklog(buffer: Buffer, format: 'xlsx' | 'json' | 'csv', preview = false): Promise<WorklogImportResult> {
  const parsed = format === 'xlsx' ? parseExcel(buffer) : format === 'json' ? parseJson(buffer) : parseCsv(buffer);
  if (parsed.entries.length === 0) {
    throw HttpError.badRequest('No valid worklog entries found in the uploaded file');
  }
  await ensureDefaults(); // so the first import does not stop the default lists from being created

  // Skip entries already in the worklog (same day and all text fields), so re-importing is safe. A row that is already there
  // but lacks a status or the achievement mark gets it from the file. Count based: three identical rows in the file and two in
  // the Workbook add one.
  const keyOf = (e: { date: string | null } & Omit<ParsedEntry, 'date'>) =>
    [
      e.date ?? '',
      normText(e.natureOfWork),
      normText(e.account),
      normText(e.projectWork),
      normText(e.importantTasksFeatures),
      normText(e.toolsTechSkills),
      normText(e.remarks),
      e.priority,
      e.rowColor ?? '',
    ].join('|');

  try {
    return await db.$transaction(
      async (tx) => {
        const days = parsed.entries.map((e) => e.date).filter((d): d is string => !!d).sort();
        const existing = await tx.worklogEntry.findMany({
          where: { OR: [{ date: null }, ...(days.length ? [{ date: { gte: days[0], lte: days[days.length - 1] } }] : [])] },
        });
        const pool = new Map<string, WorklogEntry[]>();
        for (const e of existing) {
          const k = keyOf({ ...(e as unknown as Omit<ParsedEntry, 'date'>), date: e.date ? toDay(e.date) : null });
          pool.set(k, [...(pool.get(k) ?? []), e]);
        }

        const fresh: ParsedEntry[] = [];
        let duplicates = 0;
        let merged = 0;
        let achievements = 0;
        for (const e of parsed.entries) {
          const hit = pool.get(keyOf(e))?.shift();
          if (!hit) {
            fresh.push(e);
            if (e.achievement) achievements++;
            continue;
          }
          duplicates++;
          const data: { status?: string; achievement?: boolean } = {};
          if (e.status && !hit.status) data.status = e.status;
          if (e.achievement && !hit.achievement) data.achievement = true;
          if (Object.keys(data).length) {
            await tx.worklogEntry.update({ where: { id: hit.id }, data });
            merged++;
            if (data.achievement) achievements++;
          }
        }

        const optionsAdded = await addOptions(tx, parsed);
        await tx.worklogEntry.createMany({
          data: fresh.map((e) => ({
            date: e.date,
            natureOfWork: e.natureOfWork,
            account: e.account,
            projectWork: e.projectWork,
            importantTasksFeatures: e.importantTasksFeatures,
            toolsTechSkills: e.toolsTechSkills,
            priority: e.priority,
            remarks: e.remarks,
            attachments: e.attachments,
            rowColor: e.rowColor,
            status: e.status,
            achievement: e.achievement,
            sourceType: 'MANUAL',
          })),
        });

        const result: WorklogImportResult = {
          imported: fresh.length,
          duplicates,
          merged,
          undated: fresh.filter((e) => !e.date).length,
          achievements,
          optionsAdded,
          preview,
        };
        if (preview) throw new PreviewDone(result);
        return result;
      },
      { timeout: 60000, maxWait: 10000 },
    );
  } catch (err) {
    if (err instanceof PreviewDone) return err.result;
    throw err;
  }
}

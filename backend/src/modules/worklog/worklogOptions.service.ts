// The dropdown lists of the workbook (Nature of Work, Account, Status, and the Projects of each account), shared by the
// Workbook and To-Do pages. Entries and tasks store the chosen text, so a list is only a menu: removing an option never
// changes a row, and renaming one updates the rows that use it.
import { Prisma } from '@prisma/client';
import prisma from '../../shared/db/prisma';
import { HttpError } from '../../shared/utils/httpError';
import { splitTools } from './worklog.engine';

type Db = Prisma.TransactionClient | typeof prisma;

export const OPTION_KINDS = ['NATURE', 'ACCOUNT', 'STATUS', 'PROJECT', 'TOOL'] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];

const DEFAULT_STATUSES = ['Completed', 'In Progress', 'Pending', 'Blocked'];
const DEFAULT_NATURES = ['Delivery', 'Competency', 'Pre-Sales', 'Solutioning', 'Asset Creation'];
const MAX_LENGTH = 120;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// First use: the status and nature lists of the original workbook. Accounts and projects are yours, so they start empty.
export async function ensureDefaults() {
  if ((await prisma.worklogOption.count()) > 0) return;
  await prisma.worklogOption.createMany({
    data: [
      ...DEFAULT_NATURES.map((value, i) => ({ kind: 'NATURE', value, sortOrder: i + 1 })),
      ...DEFAULT_STATUSES.map((value, i) => ({ kind: 'STATUS', value, sortOrder: i + 1 })),
    ],
  });
}

export interface OptionItem {
  id: number;
  value: string;
  used: number; // workbook entries that carry this value
}

export interface AccountItem extends OptionItem {
  projects: OptionItem[];
}

export interface OptionLists {
  natures: OptionItem[];
  accounts: AccountItem[];
  statuses: OptionItem[];
  toolList: OptionItem[]; // the Tools / Technology / Skills list, with how many rows use each
  tools: string[]; // the same names, most used first (the dropdown suggestions)
}

export async function getOptions(): Promise<OptionLists> {
  await ensureDefaults();
  const [first, entries] = await Promise.all([
    prisma.worklogOption.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.worklogEntry.findMany({ select: { natureOfWork: true, account: true, projectWork: true, status: true, toolsTechSkills: true } }),
  ]);
  // Tools already used in the log (before the list existed) join the list, so they can be renamed or removed here
  const known = new Set(first.filter((o) => o.kind === 'TOOL').map((o) => o.value.toLowerCase()));
  const missing = new Map<string, string>();
  for (const e of entries) for (const t of splitTools(e.toolsTechSkills)) if (!known.has(t.toLowerCase()) && t.length <= MAX_LENGTH) missing.set(t.toLowerCase(), t);
  for (const name of missing.values()) await learnOptions(prisma, { toolsTechSkills: name });
  const options = missing.size ? await prisma.worklogOption.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }) : first;

  const count = (pick: (e: (typeof entries)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const e of entries) {
      const v = pick(e)?.trim().toLowerCase();
      if (v) m.set(v, (m.get(v) ?? 0) + 1);
    }
    return m;
  };
  const natureUse = count((e) => e.natureOfWork);
  const statusUse = count((e) => e.status);
  const accountUse = count((e) => e.account);
  const projectUse = new Map<string, number>(); // "account\0project"
  for (const e of entries) {
    if (!e.account || !e.projectWork) continue;
    const k = `${e.account.trim().toLowerCase()}\u0000${e.projectWork.trim().toLowerCase()}`;
    projectUse.set(k, (projectUse.get(k) ?? 0) + 1);
  }
  const toolUse = new Map<string, { name: string; n: number }>();
  for (const e of entries) {
    for (const t of splitTools(e.toolsTechSkills)) {
      const k = t.toLowerCase();
      const row = toolUse.get(k);
      if (row) row.n++;
      else toolUse.set(k, { name: t, n: 1 });
    }
  }

  const toolItems = options.filter((o) => o.kind === 'TOOL').map((o) => ({ id: o.id, value: o.value, used: toolUse.get(o.value.toLowerCase())?.n ?? 0 }));
  const item = (o: { id: number; value: string }, used: number): OptionItem => ({ id: o.id, value: o.value, used });
  const ofKind = (k: OptionKind) => options.filter((o) => o.kind === k);
  return {
    natures: ofKind('NATURE').map((o) => item(o, natureUse.get(o.value.toLowerCase()) ?? 0)),
    statuses: ofKind('STATUS').map((o) => item(o, statusUse.get(o.value.toLowerCase()) ?? 0)),
    accounts: ofKind('ACCOUNT').map((a) => ({
      ...item(a, accountUse.get(a.value.toLowerCase()) ?? 0),
      projects: options
        .filter((p) => p.kind === 'PROJECT' && p.parentId === a.id)
        .map((p) => item(p, projectUse.get(`${a.value.toLowerCase()}\u0000${p.value.toLowerCase()}`) ?? 0)),
    })),
    toolList: toolItems,
    tools: [...toolItems].sort((a, b) => b.used - a.used || a.value.localeCompare(b.value)).map((t) => t.value),
  };
}

function cleanValue(raw: string): string {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!value) throw HttpError.badRequest('The name cannot be empty');
  if (value.length > MAX_LENGTH) throw HttpError.badRequest(`The name can be at most ${MAX_LENGTH} characters`);
  return value;
}

async function findSame(db: Db, kind: OptionKind, value: string, parentId: number | null, exceptId?: number) {
  const rows = await db.worklogOption.findMany({ where: { kind, parentId } });
  return rows.find((r) => r.id !== exceptId && same(r.value, value)) ?? null;
}

export async function createOption(input: { kind: OptionKind; value: string; parentId?: number | null }) {
  const value = cleanValue(input.value);
  const parentId = input.parentId ?? null;
  if (input.kind === 'PROJECT') {
    if (!parentId) throw HttpError.badRequest('A project belongs to an account');
    const parent = await prisma.worklogOption.findUnique({ where: { id: parentId } });
    if (!parent || parent.kind !== 'ACCOUNT') throw HttpError.badRequest('A project must belong to an account');
  } else if (parentId) {
    throw HttpError.badRequest('Only a project belongs to an account');
  }
  if (await findSame(prisma, input.kind, value, parentId)) throw HttpError.conflict(`"${value}" is already in the list`);
  const last = await prisma.worklogOption.aggregate({ where: { kind: input.kind, parentId }, _max: { sortOrder: true } });
  return prisma.worklogOption.create({ data: { kind: input.kind, value, parentId, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
}

// Renaming carries the new text into every entry and task that used the old one
export async function renameOption(id: number, rawValue: string) {
  const value = cleanValue(rawValue);
  const option = await prisma.worklogOption.findUnique({ where: { id } });
  if (!option) throw HttpError.notFound('Option not found');
  if (await findSame(prisma, option.kind as OptionKind, value, option.parentId, id)) throw HttpError.conflict(`"${value}" is already in the list`);
  if (option.value === value) return option;

  return prisma.$transaction(async (tx) => {
    const old = option.value;
    const parent = option.kind === 'PROJECT' && option.parentId ? await tx.worklogOption.findUnique({ where: { id: option.parentId } }) : null;
    const entries = await tx.worklogEntry.findMany({ select: { id: true, natureOfWork: true, account: true, status: true, projectWork: true } });
    const tasks = await tx.task.findMany({ select: { id: true, wlNature: true, wlAccount: true, wlProject: true } });
    const hit = (v: string | null) => v !== null && same(v, old);
    const inParent = (account: string | null) => !!parent && account !== null && same(account, parent.value);

    if (option.kind === 'NATURE') {
      const ids = entries.filter((e) => hit(e.natureOfWork)).map((e) => e.id);
      await tx.worklogEntry.updateMany({ where: { id: { in: ids } }, data: { natureOfWork: value } });
      await tx.task.updateMany({ where: { id: { in: tasks.filter((t) => hit(t.wlNature)).map((t) => t.id) } }, data: { wlNature: value } });
    } else if (option.kind === 'TOOL') {
      // tools are comma separated text: swap the one name inside each list (case-insensitive), drop it if the new name is already there
      const swap = (text: string | null) => {
        const parts = splitTools(text);
        if (!parts.some((t) => same(t, old))) return null;
        const out: string[] = [];
        for (const t of parts) {
          const n = same(t, old) ? value : t;
          if (!out.some((x) => same(x, n))) out.push(n);
        }
        return out.join(', ');
      };
      for (const e of await tx.worklogEntry.findMany({ select: { id: true, toolsTechSkills: true } })) {
        const next = swap(e.toolsTechSkills);
        if (next !== null) await tx.worklogEntry.update({ where: { id: e.id }, data: { toolsTechSkills: next } });
      }
      for (const t of await tx.task.findMany({ where: { wlTools: { not: null } }, select: { id: true, wlTools: true } })) {
        const next = swap(t.wlTools);
        if (next !== null) await tx.task.update({ where: { id: t.id }, data: { wlTools: next } });
      }
    } else if (option.kind === 'STATUS') {
      await tx.worklogEntry.updateMany({ where: { id: { in: entries.filter((e) => hit(e.status)).map((e) => e.id) } }, data: { status: value } });
    } else if (option.kind === 'ACCOUNT') {
      await tx.worklogEntry.updateMany({ where: { id: { in: entries.filter((e) => hit(e.account)).map((e) => e.id) } }, data: { account: value } });
      await tx.task.updateMany({ where: { id: { in: tasks.filter((t) => hit(t.wlAccount)).map((t) => t.id) } }, data: { wlAccount: value } });
    } else {
      // a project is only renamed on rows of its own account
      await tx.worklogEntry.updateMany({
        where: { id: { in: entries.filter((e) => hit(e.projectWork) && inParent(e.account)).map((e) => e.id) } },
        data: { projectWork: value },
      });
      await tx.task.updateMany({
        where: { id: { in: tasks.filter((t) => hit(t.wlProject) && inParent(t.wlAccount)).map((t) => t.id) } },
        data: { wlProject: value },
      });
    }
    return tx.worklogOption.update({ where: { id }, data: { value } });
  });
}

// Removing an option (an account takes its projects with it) leaves the rows that used it as they are
export async function deleteOption(id: number) {
  const option = await prisma.worklogOption.findUnique({ where: { id } });
  if (!option) throw HttpError.notFound('Option not found');
  await prisma.worklogOption.delete({ where: { id } });
}

// ─── Learning from use ──────────────────────────────────────────────────────────────────────────────────────────────

export interface UsedValues {
  natureOfWork?: string | null;
  account?: string | null;
  projectWork?: string | null;
  status?: string | null;
  toolsTechSkills?: string | null; // comma separated; each tool joins the Tools list
}

// A value typed into a dropdown that is not in its list yet is added (a project goes under its account), so every value
// in use can be picked again. `db` may be a transaction.
export async function learnOptions(db: Db, used: UsedValues) {
  const add = async (kind: OptionKind, raw: string | null | undefined, parentId: number | null = null) => {
    const value = raw?.trim().replace(/\s+/g, ' ');
    if (!value || value.length > MAX_LENGTH) return null;
    const found = await findSame(db, kind, value, parentId);
    if (found) return found;
    const last = await db.worklogOption.aggregate({ where: { kind, parentId }, _max: { sortOrder: true } });
    return db.worklogOption.create({ data: { kind, value, parentId, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
  };
  for (const tool of splitTools(used.toolsTechSkills)) await add('TOOL', tool);
  await add('NATURE', used.natureOfWork);
  await add('STATUS', used.status);
  const account = await add('ACCOUNT', used.account);
  if (account && used.projectWork) await add('PROJECT', used.projectWork, account.id);
}

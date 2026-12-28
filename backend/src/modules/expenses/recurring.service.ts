import prisma from '../../shared/db/prisma';
import { HttpError } from '../../shared/utils/httpError';
import { todayDay } from '../../shared/utils/dateText';
import { describeRule, nextAfter, parseRepeatDays, type RepeatRule, type RepeatUnit } from '../todos/recurrence';
import { transferCategoryId } from './transaction.service';
import type { CreateRecurringInput, UpdateRecurringInput } from './recurring.types';

// Repeating transactions. A rule says "this, on this schedule". When an occurrence is due it is written as an ordinary Transaction
// (dated on the day it was due, so rent due on the 1st is recorded on the 1st even if the app is first opened on the 5th), and the
// rule's nextDate moves on. Both happen in one database transaction, so an occurrence can never be written twice. The date rule is the
// same pure code as recurring tasks (todos/recurrence.ts). There is no scheduler in this local app: writing happens when the server
// starts, once a day while it is used, and whenever a rule is saved.

const MAX_PER_RULE_PER_RUN = 400; // a daily rule left for over a year is caught up over a few runs, never in an endless loop

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

// The next date after `d`. Monthly and yearly rules go back to the anchor day each time, so a rule on the 31st lands on the 30th in
// April and on the 31st again in May (the plain rule would stay on the 30th from then on).
function stepAfter(rule: RepeatRule, d: string, anchorDay: number): string {
  const next = nextAfter(rule, d);
  if (rule.unit !== 'MONTHLY' && rule.unit !== 'YEARLY') return next;
  const [y, m] = next.split('-').map(Number);
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(anchorDay, daysInMonth(y, m - 1))).padStart(2, '0')}`;
}

const include = { category: true, account: true, toAccount: true } as const;

const ruleOf = (r: { repeatUnit: string; repeatEvery: number; repeatDays: string | null }): RepeatRule => ({
  unit: r.repeatUnit as RepeatUnit,
  every: r.repeatEvery,
  days: parseRepeatDays(r.repeatDays),
});

type Row = Awaited<ReturnType<typeof prisma.recurringTransaction.findFirstOrThrow>> & {
  category: unknown;
  account: unknown;
  toAccount: unknown;
};

function present(r: Row) {
  const ended = !!r.endDate && r.nextDate > r.endDate;
  return {
    ...r,
    repeatDays: parseRepeatDays(r.repeatDays),
    summary: describeRule(ruleOf(r)),
    status: ended ? 'ENDED' : r.active ? 'ACTIVE' : 'PAUSED',
  };
}

async function assertValid(v: { type: string; categoryId?: number | null; accountId: number; toAccountId?: number | null }) {
  const isTransfer = v.type === 'TRANSFER';
  for (const id of [v.accountId, isTransfer ? v.toAccountId : null]) {
    if (id != null && !(await prisma.account.findUnique({ where: { id } }))) throw HttpError.badRequest('That account does not exist');
  }
  if (!isTransfer) {
    const category = await prisma.category.findUnique({ where: { id: v.categoryId as number } });
    if (!category) throw HttpError.badRequest('That category does not exist');
    if (category.type !== v.type) throw HttpError.badRequest(`"${category.name}" is an ${category.type.toLowerCase()} category, so it cannot be used for ${v.type.toLowerCase()}`);
  }
}

export async function listRecurring() {
  const rows = await prisma.recurringTransaction.findMany({ include, orderBy: [{ active: 'desc' }, { nextDate: 'asc' }, { id: 'asc' }] });
  return rows.map(present);
}

export async function createRecurring(data: CreateRecurringInput) {
  await assertValid(data);
  const isTransfer = data.type === 'TRANSFER';
  const row = await prisma.recurringTransaction.create({
    data: {
      type: data.type,
      amount: data.amount,
      description: data.description || null,
      categoryId: isTransfer ? await transferCategoryId() : (data.categoryId as number),
      accountId: data.accountId,
      toAccountId: isTransfer ? data.toAccountId : null,
      repeatUnit: data.repeatUnit,
      repeatEvery: data.repeatEvery,
      repeatDays: data.repeatUnit === 'WEEKLY' && data.repeatDays?.length ? Array.from(new Set(data.repeatDays)).sort().join(',') : null,
      startDate: data.startDate,
      nextDate: data.startDate,
      endDate: data.endDate ?? null,
    },
  });
  const generated = await generateDue();
  return { ...present((await prisma.recurringTransaction.findUniqueOrThrow({ where: { id: row.id }, include })) as Row), generated };
}

export async function updateRecurring(id: number, data: UpdateRecurringInput) {
  const existing = await prisma.recurringTransaction.findUnique({ where: { id } });
  if (!existing) throw HttpError.notFound('Repeating transaction not found');
  const type = data.type ?? existing.type;
  if ((type === 'TRANSFER') !== (existing.type === 'TRANSFER')) {
    throw HttpError.badRequest('A transfer cannot be turned into an expense or income, or the other way round. Delete it and add a new one');
  }
  const accountId = data.accountId ?? existing.accountId;
  const toAccountId = data.toAccountId ?? existing.toAccountId;
  if (type === 'TRANSFER' && toAccountId === accountId) throw HttpError.badRequest('A transfer needs two different accounts');
  const categoryId = type === 'TRANSFER' ? existing.categoryId : data.categoryId ?? existing.categoryId;
  await assertValid({ type, categoryId, accountId, toAccountId });
  const unit = data.repeatUnit ?? existing.repeatUnit;
  if (data.repeatDays?.length && unit !== 'WEEKLY') throw HttpError.badRequest('Days of the week only apply to a weekly repeat');

  const updateData: Record<string, unknown> = {};
  if (data.type !== undefined) updateData.type = data.type;
  if (data.amount !== undefined) updateData.amount = data.amount;
  if (data.description !== undefined) updateData.description = data.description || null;
  if (data.categoryId !== undefined && type !== 'TRANSFER') updateData.categoryId = data.categoryId;
  if (data.accountId !== undefined) updateData.accountId = data.accountId;
  if (data.toAccountId !== undefined && type === 'TRANSFER') updateData.toAccountId = data.toAccountId;
  if (data.repeatUnit !== undefined) updateData.repeatUnit = data.repeatUnit;
  if (data.repeatEvery !== undefined) updateData.repeatEvery = data.repeatEvery;
  if (data.repeatDays !== undefined || (data.repeatUnit !== undefined && unit !== 'WEEKLY')) {
    updateData.repeatDays = unit === 'WEEKLY' && data.repeatDays?.length ? Array.from(new Set(data.repeatDays)).sort().join(',') : null;
  }
  // Moving the next date by hand also moves the anchor day (the day of the month a monthly rule keeps to)
  if (data.nextDate !== undefined) {
    updateData.nextDate = data.nextDate;
    updateData.startDate = data.nextDate;
  }
  if (data.endDate !== undefined) updateData.endDate = data.endDate;
  if (data.active !== undefined) updateData.active = data.active;

  const row = await prisma.recurringTransaction.update({ where: { id }, data: updateData, include });
  const generated = await generateDue();
  const fresh = (await prisma.recurringTransaction.findUniqueOrThrow({ where: { id: row.id }, include })) as Row;
  return { ...present(fresh), generated };
}

// The transactions it already wrote are kept (they are your records); they just stop being linked to a rule.
export async function deleteRecurring(id: number) {
  const existing = await prisma.recurringTransaction.findUnique({ where: { id } });
  if (!existing) throw HttpError.notFound('Repeating transaction not found');
  await prisma.recurringTransaction.delete({ where: { id } });
}

// Writes every occurrence that is due up to `today`. Returns how many transactions were created.
export async function generateDue(today: string = todayDay()): Promise<number> {
  const due = await prisma.recurringTransaction.findMany({ where: { active: true, nextDate: { lte: today } } });
  let created = 0;
  for (const rule of due) {
    created += await prisma.$transaction(async (tx) => {
      const r = ruleOf(rule);
      const anchorDay = Number(rule.startDate.slice(8, 10));
      let next = rule.nextDate;
      let n = 0;
      while (next <= today && (!rule.endDate || next <= rule.endDate) && n < MAX_PER_RULE_PER_RUN) {
        await tx.transaction.create({
          data: {
            type: rule.type,
            amount: rule.amount,
            description: rule.description,
            date: next,
            categoryId: rule.categoryId,
            accountId: rule.accountId,
            toAccountId: rule.toAccountId,
            recurringId: rule.id,
          },
        });
        next = stepAfter(r, next, anchorDay);
        n++;
      }
      await tx.recurringTransaction.update({ where: { id: rule.id }, data: { nextDate: next } });
      return n;
    });
  }
  return created;
}

// Called before Finance requests: does the work at most once per calendar day (rules saved in between run it themselves).
let lastRunDay = '';
export async function ensureGeneratedToday(): Promise<void> {
  const today = todayDay();
  if (lastRunDay === today) return;
  try {
    await generateDue(today);
    lastRunDay = today;
  } catch (e) {
    console.error('Could not write repeating transactions:', e); // never block Finance; the next request tries again
  }
}

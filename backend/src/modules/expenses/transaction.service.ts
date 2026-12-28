import prisma from '../../shared/db/prisma';
import dayjs from 'dayjs';
import { Prisma } from '@prisma/client';
import { CreateTransactionInput, UpdateTransactionInput, TransactionQuery, TransactionSearchQuery } from './transaction.types';

// What the filters (search box, type, category, accounts, dates, amounts) need, without the paging
export type TransactionFilter = Omit<TransactionSearchQuery, 'page' | 'pageSize'>;
import { HttpError } from '../../shared/utils/httpError';
import { getMonthRange, getYearRange } from '../../shared/utils/dateUtils';
import { toDay } from '../../shared/utils/dateText';

// Income and expense are the only types that count in totals and summaries; a transfer just moves money between accounts
const COUNTED_TYPES = { in: ['EXPENSE', 'INCOME'] };
export const TRANSFER_CATEGORY_NAME = 'Transfer';

// Transfers need a category row (every transaction has one); it is a hidden system category created on first use
export async function transferCategoryId(): Promise<number> {
  const existing = await prisma.category.findFirst({ where: { type: 'TRANSFER' } });
  if (existing) return existing.id;
  const created = await prisma.category.create({ data: { name: TRANSFER_CATEGORY_NAME, type: 'TRANSFER', icon: 'SwapHoriz', color: '#78909c' } });
  return created.id;
}

function parseAccountIds(accountId?: number, accountIds?: string): number[] | undefined {
  if (accountIds) {
    const ids = accountIds.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n));
    return ids.length > 0 ? ids : undefined;
  }
  if (accountId) return [accountId];
  return undefined;
}

function applyAccountFilter(where: Record<string, unknown>, accountId?: number, accountIds?: string) {
  const ids = parseAccountIds(accountId, accountIds);
  if (ids && ids.length === 1) {
    where.accountId = ids[0];
  } else if (ids && ids.length > 1) {
    where.accountId = { in: ids };
  }
}

export async function getAllTransactions(query: TransactionQuery) {
  const where: Record<string, unknown> = {};

  if (query.year && query.month) {
    const { start, end } = getMonthRange(query.year, query.month);
    where.date = { gte: start, lte: end };
  } else if (query.year) {
    const { start, end } = getYearRange(query.year);
    where.date = { gte: start, lte: end };
  } else if (query.startDate || query.endDate) {
    where.date = {
      ...(query.startDate && { gte: toDay(query.startDate) }),
      ...(query.endDate && { lte: toDay(query.endDate) }),
    };
  }

  if (query.type) where.type = query.type;
  if (query.categoryId) where.categoryId = query.categoryId;
  applyAccountFilter(where, query.accountId, query.accountIds);

  return prisma.transaction.findMany({
    where,
    include: { category: true, account: true, toAccount: true },
    orderBy: { date: 'desc' },
  });
}

// The where clause behind the Transactions page; the Excel export uses it too, so it exports exactly what the page shows.
export async function buildTransactionWhere(query: TransactionFilter): Promise<Prisma.TransactionWhereInput> {
  const where: Prisma.TransactionWhereInput = {};

  if (query.startDate || query.endDate) {
    where.date = {
      ...(query.startDate && { gte: toDay(query.startDate) }),
      ...(query.endDate && { lte: toDay(query.endDate) }),
    };
  }
  if (query.type) where.type = query.type;
  if (query.categoryId) where.categoryId = query.categoryId;
  const accountIds = parseAccountIds(undefined, query.accountIds);
  if (accountIds) {
    // A transfer belongs to both of its accounts
    where.AND = [{ OR: [{ accountId: { in: accountIds } }, { toAccountId: { in: accountIds } }] }];
  }
  if (query.minAmount !== undefined || query.maxAmount !== undefined) {
    where.amount = {
      ...(query.minAmount !== undefined && { gte: query.minAmount }),
      ...(query.maxAmount !== undefined && { lte: query.maxAmount }),
    };
  }
  if (query.q) {
    // SQLite's LIKE treats % and _ as wildcards, so a search for "50%" would match everything. For those two characters
    // the text match is done with instr() instead (a plain, case-insensitive substring test).
    const literal = /[%_]/.test(query.q);
    const textMatches: Prisma.TransactionWhereInput[] = literal
      ? [
          {
            id: {
              in: (
                await prisma.$queryRaw<{ id: number }[]>`
                  SELECT t.id FROM "Transaction" t
                  JOIN "Category" c ON c.id = t.categoryId
                  JOIN "Account" a ON a.id = t.accountId
                  WHERE instr(lower(coalesce(t.description, '')), lower(${query.q})) > 0
                     OR instr(lower(c.name), lower(${query.q})) > 0
                     OR instr(lower(a.name), lower(${query.q})) > 0`
              ).map((r) => Number(r.id)),
            },
          },
        ]
      : [
          { description: { contains: query.q } },
          { category: { name: { contains: query.q } } },
          { account: { name: { contains: query.q } } },
        ];
    const or: Prisma.TransactionWhereInput[] = [...textMatches];
    const asNumber = Number(query.q.replace(/^\p{Sc}/u, '').replace(/,/g, ''));
    if (query.q !== '' && Number.isFinite(asNumber)) or.push({ amount: asNumber });
    where.OR = or;
  }
  return where;
}

// Paged, searchable list for the Transactions page. Totals cover every match, not only the current page.
export async function searchTransactions(query: TransactionSearchQuery) {
  const where = await buildTransactionWhere(query);

  const [items, total, sums] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: { category: true, account: true, toAccount: true },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ['type'], where, _sum: { amount: true } }),
  ]);

  const sumOf = (type: string) => sums.find((s) => s.type === type)?._sum.amount ?? 0;
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalExpense: sumOf('EXPENSE'),
    totalIncome: sumOf('INCOME'),
  };
}

export async function getTransactionById(id: number) {
  return prisma.transaction.findUnique({
    where: { id },
    include: { category: true, account: true, toAccount: true },
  });
}

// An expense must use an expense category and income an income category: a mismatch would show up in the wrong totals
async function assertCategoryMatchesType(categoryId: number, type: string) {
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) throw HttpError.badRequest('That category does not exist');
  if (category.type !== type) {
    throw HttpError.badRequest(`"${category.name}" is an ${category.type.toLowerCase()} category, so it cannot be used for ${type.toLowerCase()}`);
  }
}

async function assertAccountsExist(...ids: (number | null | undefined)[]) {
  for (const id of ids) {
    if (id == null) continue;
    if (!(await prisma.account.findUnique({ where: { id } }))) throw HttpError.badRequest('That account does not exist');
  }
}

export async function createTransaction(data: CreateTransactionInput) {
  const isTransfer = data.type === 'TRANSFER';
  if (!isTransfer) await assertCategoryMatchesType(data.categoryId!, data.type);
  await assertAccountsExist(data.accountId, isTransfer ? data.toAccountId : undefined);
  return prisma.transaction.create({
    data: {
      type: data.type,
      amount: data.amount,
      description: data.description,
      date: toDay(data.date),
      categoryId: isTransfer ? await transferCategoryId() : data.categoryId!,
      accountId: data.accountId,
      toAccountId: isTransfer ? data.toAccountId : null,
    },
    include: { category: true, account: true, toAccount: true },
  });
}

export async function updateTransaction(id: number, data: UpdateTransactionInput) {
  const existing = await prisma.transaction.findUnique({ where: { id } });
  if (!existing) throw HttpError.notFound('Transaction not found');
  const wasTransfer = existing.type === 'TRANSFER';
  const type = data.type ?? existing.type;
  if ((type === 'TRANSFER') !== wasTransfer) {
    throw HttpError.badRequest('A transfer cannot be turned into an expense or income, or the other way round. Delete it and add a new one');
  }
  const updateData: Record<string, unknown> = {};
  if (wasTransfer) {
    const from = data.accountId ?? existing.accountId;
    const to = data.toAccountId ?? existing.toAccountId;
    if (!to || from === to) throw HttpError.badRequest('A transfer needs two different accounts');
    await assertAccountsExist(from, to);
    updateData.toAccountId = to;
  } else {
    if (data.toAccountId !== undefined) throw HttpError.badRequest('Only a transfer has a target account');
    if (data.type !== undefined || data.categoryId !== undefined) {
      await assertCategoryMatchesType(data.categoryId ?? existing.categoryId, type);
    }
    if (data.categoryId !== undefined) updateData.categoryId = data.categoryId;
    if (data.accountId !== undefined) await assertAccountsExist(data.accountId);
  }
  if (data.type !== undefined) updateData.type = data.type;
  if (data.amount !== undefined) updateData.amount = data.amount;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.date !== undefined) updateData.date = toDay(data.date);
  if (data.accountId !== undefined) updateData.accountId = data.accountId;

  return prisma.transaction.update({
    where: { id },
    data: updateData,
    include: { category: true, account: true, toAccount: true },
  });
}

// Deletes several transactions in one step; ids that no longer exist are ignored. Returns how many were removed.
export async function deleteTransactions(ids: number[]) {
  const result = await prisma.transaction.deleteMany({ where: { id: { in: ids } } });
  return result.count;
}

export async function deleteTransaction(id: number) {
  return prisma.transaction.delete({ where: { id } });
}

export async function getDailyTotals(year: number, month: number, accountId?: number, accountIds?: string) {
  const { start, end } = getMonthRange(year, month);
  const where: Record<string, unknown> = { date: { gte: start, lte: end }, type: COUNTED_TYPES };
  applyAccountFilter(where, accountId, accountIds);

  const transactions = await prisma.transaction.findMany({
    where,
    select: { date: true, amount: true, type: true },
  });

  const dailyMap = new Map<string, { expense: number; income: number }>();
  for (const t of transactions) {
    const key = dayjs(t.date).format('YYYY-MM-DD');
    const existing = dailyMap.get(key) || { expense: 0, income: 0 };
    if (t.type === 'EXPENSE') {
      existing.expense += t.amount;
    } else {
      existing.income += t.amount;
    }
    dailyMap.set(key, existing);
  }

  return Array.from(dailyMap, ([date, totals]) => ({
    date,
    expense: totals.expense,
    income: totals.income,
    net: totals.income - totals.expense,
  }));
}

export async function getMonthlySummary(year: number, month: number, accountId?: number, accountIds?: string) {
  const { start, end } = getMonthRange(year, month);
  const where: Record<string, unknown> = { date: { gte: start, lte: end }, type: COUNTED_TYPES };
  applyAccountFilter(where, accountId, accountIds);

  const transactions = await prisma.transaction.findMany({
    where,
    include: { category: true },
  });

  let totalExpense = 0;
  let totalIncome = 0;

  const categoryMap = new Map<number, { categoryId: number; categoryName: string; total: number; color: string; type: string }>();
  for (const t of transactions) {
    if (t.type === 'EXPENSE') {
      totalExpense += t.amount;
    } else {
      totalIncome += t.amount;
    }

    const existing = categoryMap.get(t.categoryId);
    if (existing) {
      existing.total += t.amount;
    } else {
      categoryMap.set(t.categoryId, {
        categoryId: t.categoryId,
        categoryName: t.category.name,
        total: t.amount,
        color: t.category.color || '#607d8b',
        type: t.type,
      });
    }
  }

  return {
    totalExpense,
    totalIncome,
    net: totalIncome - totalExpense,
    categoryBreakdown: Array.from(categoryMap.values()),
  };
}

export async function getYearlySummary(year: number, accountId?: number, accountIds?: string) {
  const { start, end } = getYearRange(year);
  const where: Record<string, unknown> = { date: { gte: start, lte: end }, type: COUNTED_TYPES };
  applyAccountFilter(where, accountId, accountIds);

  const transactions = await prisma.transaction.findMany({
    where,
    select: { date: true, amount: true, type: true },
  });

  const monthlyMap = new Map<number, { expense: number; income: number }>();
  for (let m = 1; m <= 12; m++) {
    monthlyMap.set(m, { expense: 0, income: 0 });
  }

  let totalExpense = 0;
  let totalIncome = 0;

  for (const t of transactions) {
    const month = dayjs(t.date).month() + 1;
    const existing = monthlyMap.get(month)!;
    if (t.type === 'EXPENSE') {
      existing.expense += t.amount;
      totalExpense += t.amount;
    } else {
      existing.income += t.amount;
      totalIncome += t.amount;
    }
  }

  const months = Array.from(monthlyMap, ([month, totals]) => ({
    month,
    expense: totals.expense,
    income: totals.income,
    net: totals.income - totals.expense,
  }));

  return { totalExpense, totalIncome, net: totalIncome - totalExpense, months };
}

export async function getCategorySummary(year: number, month?: number, type?: string, accountId?: number, accountIds?: string) {
  let start: string;
  let end: string;

  if (month) {
    const range = getMonthRange(year, month);
    start = range.start;
    end = range.end;
  } else {
    const range = getYearRange(year);
    start = range.start;
    end = range.end;
  }

  const where: Record<string, unknown> = { date: { gte: start, lte: end }, type: COUNTED_TYPES };
  if (type === 'EXPENSE' || type === 'INCOME') where.type = type;
  applyAccountFilter(where, accountId, accountIds);

  const transactions = await prisma.transaction.findMany({
    where,
    include: { category: true },
  });

  const grandTotal = transactions.reduce((sum, t) => sum + t.amount, 0);

  const categoryMap = new Map<number, { categoryId: number; categoryName: string; total: number; color: string; type: string; percentage: number }>();
  for (const t of transactions) {
    const existing = categoryMap.get(t.categoryId);
    if (existing) {
      existing.total += t.amount;
    } else {
      categoryMap.set(t.categoryId, {
        categoryId: t.categoryId,
        categoryName: t.category.name,
        total: t.amount,
        color: t.category.color || '#607d8b',
        type: t.type,
        percentage: 0,
      });
    }
  }

  const result = Array.from(categoryMap.values()).map((c) => ({
    ...c,
    percentage: grandTotal > 0 ? Math.round((c.total / grandTotal) * 100) : 0,
  }));

  return result.sort((a, b) => b.total - a.total);
}

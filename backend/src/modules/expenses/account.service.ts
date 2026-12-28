import prisma from '../../shared/db/prisma';
import { HttpError } from '../../shared/utils/httpError';

// Balance = opening balance + income - expenses - transfers out + transfers in (all dates, computed on read)
export async function getAllAccounts() {
  const [accounts, outgoing, incoming] = await Promise.all([
    prisma.account.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { transactions: true, transfersIn: true } } },
    }),
    prisma.transaction.groupBy({ by: ['accountId', 'type'], _sum: { amount: true } }),
    prisma.transaction.groupBy({ by: ['toAccountId'], where: { type: 'TRANSFER' }, _sum: { amount: true } }),
  ]);
  return accounts.map((a) => {
    const sum = (type: string) => outgoing.find((o) => o.accountId === a.id && o.type === type)?._sum.amount ?? 0;
    const transfersIn = incoming.find((i) => i.toAccountId === a.id)?._sum.amount ?? 0;
    const balance = a.openingBalance + sum('INCOME') - sum('EXPENSE') - sum('TRANSFER') + transfersIn;
    return { ...a, balance: Math.round(balance * 100) / 100 };
  });
}

export async function createAccount(data: { name: string; icon?: string; color?: string; openingBalance?: number }) {
  return prisma.account.create({ data });
}

export async function updateAccount(id: number, data: { name?: string; icon?: string; color?: string; openingBalance?: number }) {
  return prisma.account.update({
    where: { id },
    data,
  });
}

export async function deleteAccount(id: number) {
  const txCount = await prisma.transaction.count({ where: { OR: [{ accountId: id }, { toAccountId: id }] } });
  if (txCount > 0) {
    throw HttpError.conflict(`Cannot delete account: ${txCount} transactions are using it`);
  }
  const ruleCount = await prisma.recurringTransaction.count({ where: { OR: [{ accountId: id }, { toAccountId: id }] } });
  if (ruleCount > 0) {
    throw HttpError.conflict(`Cannot delete account: ${ruleCount} repeating transaction(s) use it. Delete those first`);
  }
  return prisma.account.delete({ where: { id } });
}

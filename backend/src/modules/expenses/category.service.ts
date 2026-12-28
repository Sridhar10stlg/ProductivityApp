import prisma from '../../shared/db/prisma';
import { HttpError } from '../../shared/utils/httpError';

export async function getAllCategories(type?: string) {
  return prisma.category.findMany({
    // The hidden TRANSFER category only exists so a transfer has a category row
    where: type ? { type } : { type: { not: 'TRANSFER' } },
    orderBy: { name: 'asc' },
    include: { _count: { select: { transactions: true, budgets: true } } },
  });
}

export async function createCategory(data: { name: string; type: string; icon?: string; color?: string }) {
  return prisma.category.create({ data });
}

export async function updateCategory(id: number, data: { name?: string; icon?: string; color?: string }) {
  return prisma.category.update({
    where: { id },
    data,
  });
}

export async function deleteCategory(id: number) {
  const txCount = await prisma.transaction.count({ where: { categoryId: id } });
  if (txCount > 0) {
    throw HttpError.conflict(`Cannot delete category: ${txCount} transactions are using it`);
  }
  const budgetCount = await prisma.budget.count({ where: { categoryId: id } });
  if (budgetCount > 0) {
    throw HttpError.conflict(`Cannot delete category: ${budgetCount} budget(s) use it. Delete those budgets first`);
  }
  const ruleCount = await prisma.recurringTransaction.count({ where: { categoryId: id } });
  if (ruleCount > 0) {
    throw HttpError.conflict(`Cannot delete category: ${ruleCount} repeating transaction(s) use it. Delete those first`);
  }
  return prisma.category.delete({ where: { id } });
}

import { Request, Response } from 'express';
import { HttpError } from '../../shared/utils/httpError';
import { z } from 'zod';
import * as budgetService from './budget.service';

const budgetSchema = z.object({
  categoryId: z.number().int().positive(),
  amount: z.number().positive('Amount must be more than 0'),
  period: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'startDate must look like 2026-01-31'),
});
const budgetUpdateSchema = budgetSchema.partial();
const idParam = (raw: string) => {
  const id = parseInt(raw, 10);
  if (Number.isNaN(id)) throw HttpError.badRequest('Invalid id');
  return id;
};

export async function list(_req: Request, res: Response) {
  const budgets = await budgetService.getAllBudgets();
  res.json({ success: true, data: budgets });
}

export async function create(req: Request, res: Response) {
  const data = budgetSchema.parse(req.body);
  const budget = await budgetService.createBudget(data);
  res.status(201).json({ success: true, data: budget });
}

export async function update(req: Request, res: Response) {
  const id = idParam(req.params.id);
  const data = budgetUpdateSchema.parse(req.body);
  const budget = await budgetService.updateBudget(id, data);
  res.json({ success: true, data: budget });
}

export async function remove(req: Request, res: Response) {
  const id = idParam(req.params.id);
  await budgetService.deleteBudget(id);
  res.json({ success: true, data: null });
}

export async function summary(req: Request, res: Response) {
  const accountIds = typeof req.query.accountIds === 'string' ? req.query.accountIds : undefined;
  const result = await budgetService.getBudgetSummary(accountIds);
  res.json({ success: true, data: result });
}

import { z } from 'zod';
import { REPEAT_UNITS } from '../todos/recurrence';
import { ymdSchema } from '../../shared/utils/dateText';

const base = {
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  amount: z.number().positive('Amount must be greater than 0'),
  description: z.string().trim().max(200).optional(),
  categoryId: z.number().int().positive().optional(),
  accountId: z.number().int().positive('Account is required'),
  toAccountId: z.number().int().positive().optional(),
  repeatUnit: z.enum(REPEAT_UNITS),
  repeatEvery: z.number().int().min(1).max(365).default(1),
  repeatDays: z.array(z.number().int().min(0).max(6)).max(7).optional().nullable(), // weekly only, 0 = Sunday
  endDate: ymdSchema.optional().nullable(),
};

export const createRecurringSchema = z
  .object({ ...base, startDate: ymdSchema })
  .superRefine((v, ctx) => {
    if (v.type === 'TRANSFER') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'A transfer needs a target account' });
      else if (v.toAccountId === v.accountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'A transfer needs two different accounts' });
    } else if (!v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Category is required' });
    }
    if (v.repeatDays?.length && v.repeatUnit !== 'WEEKLY') {
      ctx.addIssue({ code: 'custom', path: ['repeatDays'], message: 'Days of the week only apply to a weekly repeat' });
    }
    if (v.endDate && v.endDate < v.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The end date must not be before the start date' });
    }
  });

// Editing changes what future occurrences look like. Occurrences already written are ordinary transactions and stay as they are.
export const updateRecurringSchema = z.object({
  type: base.type.optional(),
  amount: base.amount.optional(),
  description: z.string().trim().max(200).optional().nullable(),
  categoryId: base.categoryId,
  accountId: z.number().int().positive().optional(),
  toAccountId: base.toAccountId,
  repeatUnit: base.repeatUnit.optional(),
  repeatEvery: z.number().int().min(1).max(365).optional(),
  repeatDays: base.repeatDays,
  nextDate: ymdSchema.optional(),
  endDate: base.endDate,
  active: z.boolean().optional(),
});

export type CreateRecurringInput = z.infer<typeof createRecurringSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;

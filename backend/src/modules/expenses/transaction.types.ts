import { z } from 'zod';

export const createTransactionSchema = z.object({
  type: z.enum(['EXPENSE', 'INCOME']),
  amount: z.number().positive('Amount must be positive'),
  description: z.string().optional(),
  date: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Invalid date format',
  }),
  categoryId: z.number().int().positive('Category is required'),
  accountId: z.number().int().positive('Account is required'),
});

export const updateTransactionSchema = createTransactionSchema.partial();

export const transactionQuerySchema = z.object({
  year: z.coerce.number().int().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  type: z.enum(['EXPENSE', 'INCOME']).optional(),
  categoryId: z.coerce.number().int().optional(),
  accountId: z.coerce.number().int().optional(),
  accountIds: z.string().optional(), // comma-separated IDs e.g. "1,2,3"
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

// The full transactions page: text search, filters and paging
export const transactionSearchSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    type: z.enum(['EXPENSE', 'INCOME']).optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    accountIds: z.string().regex(/^\d+(,\d+)*$/, 'accountIds must be comma separated numbers').optional(),
    startDate: ymd.optional(),
    endDate: ymd.optional(),
    minAmount: z.coerce.number().min(0).optional(),
    maxAmount: z.coerce.number().min(0).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: 'The start date is after the end date',
  })
  .refine((v) => v.minAmount === undefined || v.maxAmount === undefined || v.minAmount <= v.maxAmount, {
    message: 'The minimum amount is above the maximum',
  });

export type TransactionSearchQuery = z.infer<typeof transactionSearchSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type TransactionQuery = z.infer<typeof transactionQuerySchema>;

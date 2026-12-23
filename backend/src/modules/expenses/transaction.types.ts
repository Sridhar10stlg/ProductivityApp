import { z } from 'zod';

// A TRANSFER moves money between two of your accounts: it is neither income nor expense. It uses accountId as the source and toAccountId as the target.
export const createTransactionSchema = z
  .object({
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  amount: z.number().positive('Amount must be positive'),
  description: z.string().optional(),
  date: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Invalid date format',
  }),
  categoryId: z.number().int().positive('Category is required').optional(),
  accountId: z.number().int().positive('Account is required'),
  toAccountId: z.number().int().positive().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'TRANSFER') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'A transfer needs a target account' });
      else if (v.toAccountId === v.accountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'A transfer needs two different accounts' });
    } else if (!v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Category is required' });
    }
  });

export const updateTransactionSchema = z.object({
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']).optional(),
  amount: z.number().positive('Amount must be positive').optional(),
  description: z.string().optional(),
  date: z.string().refine((val) => !isNaN(Date.parse(val)), { message: 'Invalid date format' }).optional(),
  categoryId: z.number().int().positive().optional(),
  accountId: z.number().int().positive().optional(),
  toAccountId: z.number().int().positive().optional(),
});

export const transactionQuerySchema = z.object({
  year: z.coerce.number().int().optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']).optional(),
  categoryId: z.coerce.number().int().optional(),
  accountId: z.coerce.number().int().optional(),
  accountIds: z.string().optional(), // comma-separated IDs e.g. "1,2,3"
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

// The filters of the transactions page (search, type, category, accounts, dates, amounts). The search list and the export share them.
const searchFilterShape = {
  q: z.string().trim().max(100).optional(),
  type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  accountIds: z.string().regex(/^\d+(,\d+)*$/, 'accountIds must be comma separated numbers').optional(),
  startDate: ymd.optional(),
  endDate: ymd.optional(),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
};

// The full transactions page: text search, filters and paging
export const transactionSearchSchema = z
  .object({
    ...searchFilterShape,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: 'The start date is after the end date',
  })
  .refine((v) => v.minAmount === undefined || v.maxAmount === undefined || v.minAmount <= v.maxAmount, {
    message: 'The minimum amount is above the maximum',
  });

// Excel export: the same filters, plus the older year / month / single account parameters
export const transactionExportSchema = z
  .object({
    ...searchFilterShape,
    year: z.coerce.number().int().min(1900).max(3000).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    accountId: z.coerce.number().int().positive().optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: 'The start date is after the end date',
  })
  .refine((v) => v.minAmount === undefined || v.maxAmount === undefined || v.minAmount <= v.maxAmount, {
    message: 'The minimum amount is above the maximum',
  })
  .refine((v) => v.month === undefined || v.year !== undefined, { message: 'A month needs a year' });

export type TransactionExportQuery = z.infer<typeof transactionExportSchema>;
export type TransactionSearchQuery = z.infer<typeof transactionSearchSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type TransactionQuery = z.infer<typeof transactionQuerySchema>;

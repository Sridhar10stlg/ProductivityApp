import { z } from 'zod';

export type TransactionType = 'EXPENSE' | 'INCOME';
// A transfer moves money between two accounts: it is neither income nor expense
export type TransactionKind = TransactionType | 'TRANSFER';

export interface Category {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  type: TransactionType;
  // Only on the list endpoint
  _count?: { transactions: number; budgets: number };
}

export interface Account {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  openingBalance?: number;
  // Only on the list endpoint: opening balance + income - expenses - transfers out + transfers in
  balance?: number;
  _count?: { transactions: number; transfersIn?: number };
}

export interface TransactionSearchParams {
  q?: string;
  type?: TransactionKind;
  categoryId?: number;
  accountIds?: string;
  startDate?: string;
  endDate?: string;
  minAmount?: number;
  maxAmount?: number;
  page?: number;
  pageSize?: number;
}

export interface TransactionSearchResult {
  items: Transaction[];
  total: number;
  page: number;
  pageSize: number;
  totalExpense: number;
  totalIncome: number;
}

export interface Transaction {
  id: number;
  type: TransactionKind;
  amount: number;
  description: string | null;
  date: string;
  categoryId: number;
  category: Category;
  accountId: number;
  account: Account;
  // Only for a transfer: the account the money went to
  toAccountId: number | null;
  toAccount?: Account | null;
  // The repeating rule that wrote it (null when you entered it yourself)
  recurringId?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyTotal {
  date: string;
  expense: number;
  income: number;
  net: number;
}

export interface MonthlySummary {
  totalExpense: number;
  totalIncome: number;
  net: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface CategoryBreakdownItem {
  categoryId: number;
  categoryName: string;
  total: number;
  color: string;
  type: string;
  percentage?: number;
}

export interface YearlySummary {
  totalExpense: number;
  totalIncome: number;
  net: number;
  months: { month: number; expense: number; income: number; net: number }[];
}

export type BudgetPeriod = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface Budget {
  id: number;
  categoryId: number;
  category: Category;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
}

export interface BudgetSummaryItem {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string | null;
  budgetAmount: number;
  period: BudgetPeriod;
  startDate: string;
  spent: number;
  remaining: number;
  percentage: number;
  periodStart: string;
  periodEnd: string;
}

export interface BudgetFormData {
  categoryId: number;
  amount: number;
  period: BudgetPeriod;
  startDate: string;
}

export const transactionFormSchema = z
  .object({
    type: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
    amount: z.number().positive('Amount must be greater than 0'),
    description: z.string().optional(),
    date: z.string().min(1, 'Date is required'),
    categoryId: z.number().positive().optional(),
    accountId: z.number({ error: 'Account is required' }).positive('Account is required'),
    toAccountId: z.number().positive().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'TRANSFER') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose the account the money goes to' });
      else if (v.toAccountId === v.accountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose two different accounts' });
    } else if (!v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Category is required' });
    }
  });

export type TransactionFormData = z.infer<typeof transactionFormSchema>;

export type RepeatUnit = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurringTransaction {
  id: number;
  type: TransactionKind;
  amount: number;
  description: string | null;
  categoryId: number;
  category: Category;
  accountId: number;
  account: Account;
  toAccountId: number | null;
  toAccount?: Account | null;
  repeatUnit: RepeatUnit;
  repeatEvery: number;
  repeatDays: number[] | null;
  startDate: string;
  nextDate: string;
  endDate: string | null;
  active: boolean;
  summary: string; // "Every month", "Every 2 weeks on Mon, Wed", ...
  status: 'ACTIVE' | 'PAUSED' | 'ENDED';
  generated?: number; // only on the response to a save: how many transactions it wrote right away
}

export interface RecurringFormData {
  type: TransactionKind;
  amount: number;
  description?: string;
  categoryId?: number;
  accountId: number;
  toAccountId?: number;
  repeatUnit: RepeatUnit;
  repeatEvery: number;
  repeatDays?: number[] | null;
  startDate: string;
  endDate?: string | null;
}

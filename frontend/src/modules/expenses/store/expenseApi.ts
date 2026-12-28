import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  Transaction,
  Category,
  Account,
  Budget,
  BudgetSummaryItem,
  BudgetFormData,
  DailyTotal,
  MonthlySummary,
  YearlySummary,
  CategoryBreakdownItem,
  TransactionFormData,
  TransactionType,
  TransactionKind,
  TransactionSearchParams,
  TransactionSearchResult,
  RecurringTransaction,
  RecurringFormData,
} from '../types/expense.types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export const transactionApi = createApi({
  reducerPath: 'transactionApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/v1' }),
  tagTypes: ['Transaction', 'Category', 'Summary', 'Account', 'Budget', 'FinanceSettings', 'Recurring'],
  endpoints: (builder) => ({
    // Transactions CRUD
    getTransactions: builder.query<Transaction[], { year?: number; month?: number; type?: TransactionKind; categoryId?: number; accountId?: number; accountIds?: string; startDate?: string; endDate?: string }>({
      query: (params) => ({ url: '/transactions', params }),
      transformResponse: (response: ApiResponse<Transaction[]>) => response.data,
      providesTags: ['Transaction'],
    }),

    searchTransactions: builder.query<TransactionSearchResult, TransactionSearchParams>({
      query: (params) => ({ url: '/transactions/search', params }),
      transformResponse: (response: ApiResponse<TransactionSearchResult>) => response.data,
      providesTags: ['Transaction'],
    }),

    createTransaction: builder.mutation<Transaction, TransactionFormData>({
      query: (body) => ({ url: '/transactions', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Transaction>) => response.data,
      invalidatesTags: ['Transaction', 'Summary', 'Account'],
    }),

    updateTransaction: builder.mutation<Transaction, { id: number; data: Partial<TransactionFormData> }>({
      query: ({ id, data }) => ({ url: `/transactions/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<Transaction>) => response.data,
      invalidatesTags: ['Transaction', 'Summary', 'Account'],
    }),

    deleteTransaction: builder.mutation<void, number>({
      query: (id) => ({ url: `/transactions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Transaction', 'Summary', 'Account'],
    }),

    // Several at once (Transactions page, select mode)
    deleteTransactions: builder.mutation<{ deleted: number }, number[]>({
      query: (ids) => ({ url: '/transactions/bulk-delete', method: 'POST', body: { ids } }),
      transformResponse: (response: ApiResponse<{ deleted: number }>) => response.data,
      invalidatesTags: ['Transaction', 'Summary', 'Account'],
    }),

    // Summaries
    getDailyTotals: builder.query<DailyTotal[], { year: number; month: number; accountId?: number; accountIds?: string }>({
      query: (params) => ({ url: '/transactions/summary/daily', params }),
      transformResponse: (response: ApiResponse<DailyTotal[]>) => response.data,
      providesTags: ['Summary'],
    }),

    getMonthlySummary: builder.query<MonthlySummary, { year: number; month: number; accountId?: number; accountIds?: string }>({
      query: (params) => ({ url: '/transactions/summary/monthly', params }),
      transformResponse: (response: ApiResponse<MonthlySummary>) => response.data,
      providesTags: ['Summary'],
    }),

    getYearlySummary: builder.query<YearlySummary, { year: number; accountId?: number; accountIds?: string }>({
      query: (params) => ({ url: '/transactions/summary/yearly', params }),
      transformResponse: (response: ApiResponse<YearlySummary>) => response.data,
      providesTags: ['Summary'],
    }),

    getCategorySummary: builder.query<CategoryBreakdownItem[], { year: number; month?: number; type?: TransactionType; accountId?: number; accountIds?: string }>({
      query: (params) => ({ url: '/transactions/summary/category', params }),
      transformResponse: (response: ApiResponse<CategoryBreakdownItem[]>) => response.data,
      providesTags: ['Summary'],
    }),

    // Categories
    getCategories: builder.query<Category[], { type?: TransactionType } | void>({
      query: (params) => ({ url: '/categories', params: params || {} }),
      transformResponse: (response: ApiResponse<Category[]>) => response.data,
      providesTags: ['Category'],
    }),

    createCategory: builder.mutation<Category, { name: string; type: TransactionType; icon?: string; color?: string }>({
      query: (body) => ({ url: '/categories', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Category>) => response.data,
      invalidatesTags: ['Category'],
    }),

    updateCategory: builder.mutation<Category, { id: number; data: { name?: string; icon?: string; color?: string } }>({
      query: ({ id, data }) => ({ url: `/categories/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<Category>) => response.data,
      invalidatesTags: ['Category', 'Transaction', 'Summary', 'Budget'],
    }),

    deleteCategory: builder.mutation<void, number>({
      query: (id) => ({ url: `/categories/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Category'],
    }),

    // Currency used to show and export every amount
    getFinanceSettings: builder.query<{ currency: string; currencies: string[] }, void>({
      query: () => '/finance-settings',
      transformResponse: (response: ApiResponse<{ currency: string; currencies: string[] }>) => response.data,
      providesTags: ['FinanceSettings'],
    }),

    updateFinanceSettings: builder.mutation<{ currency: string; currencies: string[] }, { currency: string }>({
      query: (body) => ({ url: '/finance-settings', method: 'PUT', body }),
      transformResponse: (response: ApiResponse<{ currency: string; currencies: string[] }>) => response.data,
      invalidatesTags: ['FinanceSettings'],
    }),

    // Accounts
    getAccounts: builder.query<Account[], void>({
      query: () => '/accounts',
      transformResponse: (response: ApiResponse<Account[]>) => response.data,
      providesTags: ['Account'],
    }),

    createAccount: builder.mutation<Account, { name: string; icon?: string; color?: string; openingBalance?: number }>({
      query: (body) => ({ url: '/accounts', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Account>) => response.data,
      invalidatesTags: ['Account'],
    }),

    updateAccount: builder.mutation<Account, { id: number; data: { name?: string; icon?: string; color?: string; openingBalance?: number } }>({
      query: ({ id, data }) => ({ url: `/accounts/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<Account>) => response.data,
      invalidatesTags: ['Account', 'Transaction', 'Summary'],
    }),

    deleteAccount: builder.mutation<void, number>({
      query: (id) => ({ url: `/accounts/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Account'],
    }),

    // Budgets
    getBudgets: builder.query<Budget[], void>({
      query: () => '/budgets',
      transformResponse: (response: ApiResponse<Budget[]>) => response.data,
      providesTags: ['Budget'],
    }),

    getBudgetSummary: builder.query<BudgetSummaryItem[], { accountIds?: string } | void>({
      query: (params) => ({ url: '/budgets/summary', params: params || undefined }),
      transformResponse: (response: ApiResponse<BudgetSummaryItem[]>) => response.data,
      providesTags: ['Budget', 'Transaction'],
    }),

    createBudget: builder.mutation<Budget, BudgetFormData>({
      query: (body) => ({ url: '/budgets', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Budget>) => response.data,
      invalidatesTags: ['Budget'],
    }),

    updateBudget: builder.mutation<Budget, { id: number; data: Partial<BudgetFormData> }>({
      query: ({ id, data }) => ({ url: `/budgets/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<Budget>) => response.data,
      invalidatesTags: ['Budget'],
    }),

    deleteBudget: builder.mutation<void, number>({
      query: (id) => ({ url: `/budgets/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Budget'],
    }),

    // Import/Export
    // Repeating transactions. A save can write transactions straight away (a rule that starts in the past), so it refreshes the rest too.
    getRecurring: builder.query<RecurringTransaction[], void>({
      query: () => '/recurring-transactions',
      transformResponse: (response: ApiResponse<RecurringTransaction[]>) => response.data,
      providesTags: ['Recurring'],
    }),
    createRecurring: builder.mutation<RecurringTransaction, RecurringFormData>({
      query: (body) => ({ url: '/recurring-transactions', method: 'POST', body }),
      transformResponse: (response: ApiResponse<RecurringTransaction>) => response.data,
      invalidatesTags: ['Recurring', 'Transaction', 'Summary', 'Account', 'Budget'],
    }),
    updateRecurring: builder.mutation<RecurringTransaction, { id: number; data: Partial<RecurringFormData> & { nextDate?: string; active?: boolean } }>({
      query: ({ id, data }) => ({ url: `/recurring-transactions/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<RecurringTransaction>) => response.data,
      invalidatesTags: ['Recurring', 'Transaction', 'Summary', 'Account', 'Budget'],
    }),
    deleteRecurring: builder.mutation<void, number>({
      query: (id) => ({ url: `/recurring-transactions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Recurring', 'Transaction'],
    }),

    importExcel: builder.mutation<
      { totalRows: number; imported: number; duplicates: number; skipped: number; accountsCreated: number; categoriesCreated: number },
      FormData
    >({
      query: (formData) => ({
        url: '/data/import',
        method: 'POST',
        body: formData,
      }),
      transformResponse: (response: ApiResponse<{ totalRows: number; imported: number; duplicates: number; skipped: number; accountsCreated: number; categoriesCreated: number }>) => response.data,
      invalidatesTags: ['Transaction', 'Summary', 'Category', 'Account'],
    }),
  }),
});

export const {
  useGetTransactionsQuery,
  useCreateTransactionMutation,
  useUpdateTransactionMutation,
  useDeleteTransactionMutation,
  useDeleteTransactionsMutation,
  useGetDailyTotalsQuery,
  useGetMonthlySummaryQuery,
  useGetYearlySummaryQuery,
  useGetCategorySummaryQuery,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useGetAccountsQuery,
  useGetFinanceSettingsQuery,
  useUpdateFinanceSettingsMutation,
  useCreateAccountMutation,
  useUpdateAccountMutation,
  useDeleteAccountMutation,
  useSearchTransactionsQuery,
  useImportExcelMutation,
  useGetBudgetsQuery,
  useGetBudgetSummaryQuery,
  useCreateBudgetMutation,
  useUpdateBudgetMutation,
  useDeleteBudgetMutation,
  useGetRecurringQuery,
  useCreateRecurringMutation,
  useUpdateRecurringMutation,
  useDeleteRecurringMutation,
} = transactionApi;

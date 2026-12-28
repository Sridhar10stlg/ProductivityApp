import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  WorklogEntry,
  CreateWorklogData,
  UpdateWorklogData,
  OptionLists,
  OptionKind,
  WorklogSearchResult,
  WorklogDashboard,
  WorklogImportResult,
} from '../types/worklog.types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

const unwrap = <T,>(response: ApiResponse<T>) => response.data;

// The Worklog changes behind this page's back when a task is completed on the To-Do page, so every query here is
// refreshed when a page that shows it is opened.
const FRESH = { refetchOnMountOrArgChange: true } as const;

export const worklogApi = createApi({
  reducerPath: 'worklogApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/v1' }),
  tagTypes: ['Worklog', 'WorklogOption'],
  endpoints: (builder) => ({
    getWorklogs: builder.query<WorklogEntry[], { from?: string; to?: string }>({
      query: (params) => ({ url: '/worklog', params }),
      transformResponse: unwrap<WorklogEntry[]>,
      providesTags: ['Worklog'],
      ...FRESH,
    }),

    createWorklog: builder.mutation<WorklogEntry, CreateWorklogData>({
      query: (body) => ({ url: '/worklog', method: 'POST', body }),
      transformResponse: unwrap<WorklogEntry>,
      invalidatesTags: ['Worklog', 'WorklogOption'],
    }),

    updateWorklog: builder.mutation<WorklogEntry, { id: number; data: UpdateWorklogData }>({
      query: ({ id, data }) => ({ url: `/worklog/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<WorklogEntry>,
      invalidatesTags: ['Worklog', 'WorklogOption'],
    }),

    deleteWorklog: builder.mutation<void, number>({
      query: (id) => ({ url: `/worklog/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Worklog', 'WorklogOption'],
    }),

    searchWorklogs: builder.query<WorklogSearchResult, { q: string; limit?: number }>({
      query: (params) => ({ url: '/worklog/search', params }),
      transformResponse: unwrap<WorklogSearchResult>,
      providesTags: ['Worklog'],
    }),

    getDashboard: builder.query<WorklogDashboard, { month?: string; account?: string }>({
      query: (params) => ({ url: '/worklog/dashboard', params }),
      transformResponse: unwrap<WorklogDashboard>,
      providesTags: ['Worklog'],
      ...FRESH,
    }),

    // The dropdown lists (Nature of Work, Account, Status, Projects per account)
    getOptions: builder.query<OptionLists, void>({
      query: () => '/worklog/options',
      transformResponse: unwrap<OptionLists>,
      providesTags: ['WorklogOption'],
      ...FRESH,
    }),

    createOption: builder.mutation<unknown, { kind: OptionKind; value: string; parentId?: number | null }>({
      query: (body) => ({ url: '/worklog/options', method: 'POST', body }),
      invalidatesTags: ['WorklogOption'],
    }),

    // Renaming also rewrites the rows that used the old text, here and on the To-Do page
    renameOption: builder.mutation<unknown, { id: number; value: string }>({
      query: ({ id, value }) => ({ url: `/worklog/options/${id}`, method: 'PUT', body: { value } }),
      invalidatesTags: ['WorklogOption', 'Worklog'],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          const { todoApi } = await import('../../todos/store/todoApi'); // loaded on demand: the two slices never import each other at start-up
          dispatch(todoApi.util.invalidateTags(['Task']));
        } catch {
          /* the error notice explains it */
        }
      },
    }),

    deleteOption: builder.mutation<void, number>({
      query: (id) => ({ url: `/worklog/options/${id}`, method: 'DELETE' }),
      invalidatesTags: ['WorklogOption'],
    }),

    // Import with preview=true runs everything and rolls it back, so the counts are exactly what the import will do
    importWorklog: builder.mutation<WorklogImportResult, { file: File; preview?: boolean }>({
      query: ({ file, preview }) => {
        const body = new FormData();
        body.append('file', file);
        return { url: `/worklog/data/import${preview ? '?preview=true' : ''}`, method: 'POST', body };
      },
      transformResponse: unwrap<WorklogImportResult>,
      async onQueryStarted({ preview }, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          if (!preview) dispatch(worklogApi.util.invalidateTags(['Worklog', 'WorklogOption']));
        } catch {
          /* the error notice explains it */
        }
      },
    }),
  }),
});

export const {
  useGetWorklogsQuery,
  useCreateWorklogMutation,
  useUpdateWorklogMutation,
  useDeleteWorklogMutation,
  useSearchWorklogsQuery,
  useGetDashboardQuery,
  useGetOptionsQuery,
  useCreateOptionMutation,
  useRenameOptionMutation,
  useDeleteOptionMutation,
  useImportWorklogMutation,
} = worklogApi;

import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { TaskList, Task, UpdatedTask, TaskStats, CreateTaskData, UpdateTaskData, SmartView } from '../types/todo.types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export const todoApi = createApi({
  reducerPath: 'todoApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/v1' }),
  tagTypes: ['Task', 'TaskList', 'TaskStats'],
  endpoints: (builder) => ({
    // ─── Lists ────────────────────────────────────
    getLists: builder.query<TaskList[], void>({
      query: () => '/lists',
      transformResponse: (response: ApiResponse<TaskList[]>) => response.data,
      providesTags: ['TaskList'],
    }),

    createList: builder.mutation<TaskList, { name: string; icon?: string; color?: string }>({
      query: (body) => ({ url: '/lists', method: 'POST', body }),
      transformResponse: (response: ApiResponse<TaskList>) => response.data,
      invalidatesTags: ['TaskList'],
    }),

    updateList: builder.mutation<TaskList, { id: number; data: Partial<{ name: string; icon: string; color: string; sortOrder: number; keyPrefix: string }> }>({
      query: ({ id, data }) => ({ url: `/lists/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<TaskList>) => response.data,
      invalidatesTags: ['TaskList'],
    }),

    deleteList: builder.mutation<void, number>({
      query: (id) => ({ url: `/lists/${id}`, method: 'DELETE' }),
      invalidatesTags: ['TaskList', 'Task', 'TaskStats'],
    }),

    // ─── Tasks ────────────────────────────────────
    getTasks: builder.query<Task[], { view?: SmartView; listId?: number; q?: string }>({
      query: (params) => ({ url: '/tasks', params }),
      transformResponse: (response: ApiResponse<Task[]>) => response.data,
      providesTags: ['Task'],
    }),

    // Drag and drop: the ids in their new order
    reorderTasks: builder.mutation<void, number[]>({
      query: (ids) => ({ url: '/tasks/reorder', method: 'PUT', body: { ids } }),
      invalidatesTags: ['Task'],
    }),

    // Exact ticket id lookup (PER-15), for the deep link and for Enter in the search box
    getTaskByKey: builder.query<Task, string>({
      query: (key) => `/tasks/key/${encodeURIComponent(key)}`,
      transformResponse: (response: ApiResponse<Task>) => response.data,
      providesTags: ['Task'],
    }),

    getTask: builder.query<Task, number>({
      query: (id) => `/tasks/${id}`,
      transformResponse: (response: ApiResponse<Task>) => response.data,
      providesTags: ['Task'],
    }),

    createTask: builder.mutation<Task, CreateTaskData>({
      query: (body) => ({ url: '/tasks', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Task>) => response.data,
      invalidatesTags: ['Task', 'TaskStats', 'TaskList'],
    }),

    updateTask: builder.mutation<UpdatedTask, { id: number; data: UpdateTaskData }>({
      query: ({ id, data }) => ({ url: `/tasks/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<UpdatedTask>) => response.data,
      invalidatesTags: ['Task', 'TaskStats', 'TaskList'],
    }),

    getReminderStatus: builder.query<{ configured: boolean; to: string | null; leadMinutes: number }, void>({
      query: () => '/reminders/status',
      transformResponse: (response: ApiResponse<{ configured: boolean; to: string | null; leadMinutes: number }>) => response.data,
    }),

    sendTestEmail: builder.mutation<{ sent: boolean }, void>({
      query: () => ({ url: '/reminders/test', method: 'POST', body: {} }),
      transformResponse: (response: ApiResponse<{ sent: boolean }>) => response.data,
    }),

    deleteTask: builder.mutation<void, number>({
      query: (id) => ({ url: `/tasks/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Task', 'TaskStats', 'TaskList'],
    }),

    getTaskStats: builder.query<TaskStats, void>({
      query: () => '/tasks/stats',
      transformResponse: (response: ApiResponse<TaskStats>) => response.data,
      providesTags: ['TaskStats'],
    }),
  }),
});

export const {
  useGetReminderStatusQuery,
  useSendTestEmailMutation,
  useGetListsQuery,
  useCreateListMutation,
  useUpdateListMutation,
  useDeleteListMutation,
  useGetTasksQuery,
  useGetTaskQuery,
  useLazyGetTaskByKeyQuery,
  useGetTaskByKeyQuery,
  useReorderTasksMutation,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useGetTaskStatsQuery,
} = todoApi;

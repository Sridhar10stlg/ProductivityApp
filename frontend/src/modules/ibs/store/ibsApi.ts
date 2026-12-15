import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  BristolReport,
  IbsDay,
  IbsImportResult,
  Insights,
  Meal,
  MealData,
  Movement,
  MovementData,
  Reference,
  SaveDayData,
  Summary,
  TriggerCategory,
  TriggerTag,
} from '../types/ibs.types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

const unwrap = <T,>(response: ApiResponse<T>) => response.data;

export const ibsApi = createApi({
  reducerPath: 'ibsApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/v1/ibs' }),
  // IbsDay: anything derived from the log (days, summaries, charts, insights). IbsTrigger: the tag list.
  tagTypes: ['IbsDay', 'IbsTrigger'],
  endpoints: (builder) => ({
    getReference: builder.query<Reference, void>({
      query: () => '/reference',
      transformResponse: unwrap<Reference>,
    }),

    // ─── Days ───
    getDays: builder.query<IbsDay[], { from: string; to: string }>({
      query: (params) => ({ url: '/days', params }),
      transformResponse: unwrap<IbsDay[]>,
      providesTags: ['IbsDay'],
    }),
    getDay: builder.query<IbsDay, string>({
      query: (date) => `/days/${date}`,
      transformResponse: unwrap<IbsDay>,
      providesTags: ['IbsDay'],
    }),
    saveDay: builder.mutation<IbsDay, { date: string; data: SaveDayData }>({
      query: ({ date, data }) => ({ url: `/days/${date}`, method: 'PUT', body: data }),
      transformResponse: unwrap<IbsDay>,
      invalidatesTags: ['IbsDay'],
    }),

    // ─── Movements ───
    createMovement: builder.mutation<Movement, MovementData>({
      query: (body) => ({ url: '/movements', method: 'POST', body }),
      transformResponse: unwrap<Movement>,
      invalidatesTags: ['IbsDay'],
    }),
    updateMovement: builder.mutation<Movement, { id: number; data: Partial<MovementData> }>({
      query: ({ id, data }) => ({ url: `/movements/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<Movement>,
      invalidatesTags: ['IbsDay'],
    }),
    deleteMovement: builder.mutation<void, number>({
      query: (id) => ({ url: `/movements/${id}`, method: 'DELETE' }),
      invalidatesTags: ['IbsDay'],
    }),

    // ─── Meals ───
    createMeal: builder.mutation<Meal, MealData>({
      query: (body) => ({ url: '/meals', method: 'POST', body }),
      transformResponse: unwrap<Meal>,
      invalidatesTags: ['IbsDay', 'IbsTrigger'],
    }),
    updateMeal: builder.mutation<Meal, { id: number; data: Partial<MealData> }>({
      query: ({ id, data }) => ({ url: `/meals/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<Meal>,
      invalidatesTags: ['IbsDay', 'IbsTrigger'],
    }),
    deleteMeal: builder.mutation<void, number>({
      query: (id) => ({ url: `/meals/${id}`, method: 'DELETE' }),
      invalidatesTags: ['IbsDay', 'IbsTrigger'],
    }),

    // ─── Triggers ───
    getTriggers: builder.query<TriggerTag[], void>({
      query: () => '/triggers',
      transformResponse: unwrap<TriggerTag[]>,
      providesTags: ['IbsTrigger'],
    }),
    createTrigger: builder.mutation<TriggerTag, { name: string; category?: TriggerCategory }>({
      query: (body) => ({ url: '/triggers', method: 'POST', body }),
      transformResponse: unwrap<TriggerTag>,
      invalidatesTags: ['IbsTrigger'],
    }),
    updateTrigger: builder.mutation<TriggerTag, { id: number; data: Partial<Pick<TriggerTag, 'name' | 'category' | 'archived'>> }>({
      query: ({ id, data }) => ({ url: `/triggers/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<TriggerTag>,
      invalidatesTags: ['IbsTrigger', 'IbsDay'],
    }),
    deleteTrigger: builder.mutation<void, number>({
      query: (id) => ({ url: `/triggers/${id}`, method: 'DELETE' }),
      invalidatesTags: ['IbsTrigger', 'IbsDay'],
    }),

    // ─── Reports ───
    getSummary: builder.query<Summary, { from: string; to: string }>({
      query: (params) => ({ url: '/summary', params }),
      transformResponse: unwrap<Summary>,
      providesTags: ['IbsDay'],
    }),
    getBristol: builder.query<BristolReport, { from: string; to: string; heat: 'worst' | 'avg' }>({
      query: (params) => ({ url: '/bristol', params }),
      transformResponse: unwrap<BristolReport>,
      providesTags: ['IbsDay'],
    }),
    getInsights: builder.query<Insights, { from: string; to: string }>({
      query: (params) => ({ url: '/insights', params }),
      transformResponse: unwrap<Insights>,
      providesTags: ['IbsDay', 'IbsTrigger'],
    }),

    // ─── Import ───
    importIbs: builder.mutation<IbsImportResult, File>({
      query: (file) => {
        const body = new FormData();
        body.append('file', file);
        return { url: '/data/import', method: 'POST', body };
      },
      transformResponse: unwrap<IbsImportResult>,
      invalidatesTags: ['IbsDay', 'IbsTrigger'],
    }),
  }),
});

export const {
  useGetReferenceQuery,
  useGetDaysQuery,
  useGetDayQuery,
  useSaveDayMutation,
  useCreateMovementMutation,
  useUpdateMovementMutation,
  useDeleteMovementMutation,
  useCreateMealMutation,
  useUpdateMealMutation,
  useDeleteMealMutation,
  useGetTriggersQuery,
  useCreateTriggerMutation,
  useUpdateTriggerMutation,
  useDeleteTriggerMutation,
  useGetSummaryQuery,
  useGetBristolQuery,
  useGetInsightsQuery,
  useImportIbsMutation,
} = ibsApi;

import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  BristolReport,
  Habit,
  HabitAuto,
  IbsDay,
  IbsImportResult,
  Insights,
  Meal,
  MealData,
  Medication,
  MedicationData,
  MedicationName,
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
  // IbsDay: anything derived from the log (days, summaries, charts, insights). IbsTrigger: the tag list. IbsHabit: the habit list.
  tagTypes: ['IbsDay', 'IbsTrigger', 'IbsHabit'],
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

    setHabitCheck: builder.mutation<IbsDay, { date: string; habitId: number; done: boolean }>({
      query: ({ date, habitId, done }) => ({ url: `/days/${date}/habits/${habitId}`, method: 'PUT', body: { done } }),
      transformResponse: unwrap<IbsDay>,
      invalidatesTags: ['IbsDay', 'IbsHabit'],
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

    // ─── Medication ───
    getMedicationNames: builder.query<MedicationName[], void>({
      query: () => '/medications/names',
      transformResponse: unwrap<MedicationName[]>,
      providesTags: ['IbsDay'],
    }),
    createMedication: builder.mutation<Medication, MedicationData>({
      query: (body) => ({ url: '/medications', method: 'POST', body }),
      transformResponse: unwrap<Medication>,
      invalidatesTags: ['IbsDay'],
    }),
    updateMedication: builder.mutation<Medication, { id: number; data: Partial<MedicationData> }>({
      query: ({ id, data }) => ({ url: `/medications/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<Medication>,
      invalidatesTags: ['IbsDay'],
    }),
    deleteMedication: builder.mutation<void, number>({
      query: (id) => ({ url: `/medications/${id}`, method: 'DELETE' }),
      invalidatesTags: ['IbsDay'],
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

    // ─── Food habits ───
    getHabits: builder.query<Habit[], void>({
      query: () => '/habits',
      transformResponse: unwrap<Habit[]>,
      providesTags: ['IbsHabit'],
    }),
    createHabit: builder.mutation<Habit, { name: string; auto?: HabitAuto | null }>({
      query: (body) => ({ url: '/habits', method: 'POST', body }),
      transformResponse: unwrap<Habit>,
      invalidatesTags: ['IbsHabit', 'IbsDay'],
    }),
    updateHabit: builder.mutation<Habit, { id: number; data: Partial<Pick<Habit, 'name' | 'archived' | 'sortOrder' | 'auto'>> }>({
      query: ({ id, data }) => ({ url: `/habits/${id}`, method: 'PUT', body: data }),
      transformResponse: unwrap<Habit>,
      invalidatesTags: ['IbsHabit', 'IbsDay'],
    }),
    deleteHabit: builder.mutation<void, number>({
      query: (id) => ({ url: `/habits/${id}`, method: 'DELETE' }),
      invalidatesTags: ['IbsHabit', 'IbsDay'],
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
    // preview: true runs the import and rolls it back, so the counts are exactly what a real import would do
    importIbs: builder.mutation<IbsImportResult, { file: File; preview?: boolean }>({
      query: ({ file, preview }) => {
        const body = new FormData();
        body.append('file', file);
        return { url: '/data/import', method: 'POST', body, params: preview ? { preview: 'true' } : undefined };
      },
      transformResponse: unwrap<IbsImportResult>,
      invalidatesTags: (_r, _e, arg) => (arg.preview ? [] : ['IbsDay', 'IbsTrigger', 'IbsHabit']),
    }),
  }),
});

export const {
  useGetReferenceQuery,
  useGetDaysQuery,
  useGetDayQuery,
  useSaveDayMutation,
  useSetHabitCheckMutation,
  useGetHabitsQuery,
  useCreateHabitMutation,
  useUpdateHabitMutation,
  useDeleteHabitMutation,
  useCreateMovementMutation,
  useUpdateMovementMutation,
  useDeleteMovementMutation,
  useCreateMealMutation,
  useUpdateMealMutation,
  useDeleteMealMutation,
  useGetMedicationNamesQuery,
  useCreateMedicationMutation,
  useUpdateMedicationMutation,
  useDeleteMedicationMutation,
  useGetTriggersQuery,
  useCreateTriggerMutation,
  useUpdateTriggerMutation,
  useDeleteTriggerMutation,
  useGetSummaryQuery,
  useGetBristolQuery,
  useGetInsightsQuery,
  useImportIbsMutation,
} = ibsApi;

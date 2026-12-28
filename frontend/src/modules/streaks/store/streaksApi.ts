import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type {
  Habit,
  HabitSettings,
  DayScore,
  SaveDayData,
  StreaksConfig,
  StreaksSummary,
  WeeklyReview,
  LeetCodeData,
  LeetCodeEntry,
  LeetCodeFormData,
  StreaksImportResult,
  HabitGroup,
  HabitStats,
  JsonPreviewHabit,
  JsonMappingItem,
  JsonImportResult,
} from '../types/streaks.types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export const streaksApi = createApi({
  reducerPath: 'streaksApi',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/v1/streaks' }),
  // StreakConfig: settings and habits. StreakDay: anything computed from the daily log.
  tagTypes: ['StreakConfig', 'StreakDay', 'LeetCode'],
  endpoints: (builder) => ({
    // ─── Configuration ───
    getConfig: builder.query<StreaksConfig, void>({
      query: () => '/config',
      transformResponse: (response: ApiResponse<StreaksConfig>) => response.data,
      providesTags: ['StreakConfig'],
    }),

    updateSettings: builder.mutation<HabitSettings, Partial<Omit<HabitSettings, 'id'>>>({
      query: (body) => ({ url: '/settings', method: 'PUT', body }),
      transformResponse: (response: ApiResponse<HabitSettings>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay', 'LeetCode'],
    }),

    createHabit: builder.mutation<Habit, { name: string; group: HabitGroup; startDate?: string | null; weekdays?: number[] | null; weeklyTarget?: number | null }>({
      query: (body) => ({ url: '/habits', method: 'POST', body }),
      transformResponse: (response: ApiResponse<Habit>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay'],
    }),

    updateHabit: builder.mutation<Habit, { id: number; data: Partial<Pick<Habit, 'name' | 'group' | 'startDate' | 'weekdays' | 'weeklyTarget' | 'archived'>> }>({
      query: ({ id, data }) => ({ url: `/habits/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<Habit>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay'],
    }),

    reorderHabits: builder.mutation<Habit[], number[]>({
      query: (ids) => ({ url: '/habits/order', method: 'PUT', body: { ids } }),
      transformResponse: (response: ApiResponse<Habit[]>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay'],
    }),

    deleteHabit: builder.mutation<void, number>({
      query: (id) => ({ url: `/habits/${id}`, method: 'DELETE' }),
      invalidatesTags: ['StreakConfig', 'StreakDay'],
    }),

    // ─── Daily log ───
    getDays: builder.query<DayScore[], { from: string; to: string }>({
      query: (params) => ({ url: '/days', params }),
      transformResponse: (response: ApiResponse<DayScore[]>) => response.data,
      providesTags: ['StreakDay'],
    }),

    saveDay: builder.mutation<DayScore, { date: string; data: SaveDayData }>({
      query: ({ date, data }) => ({ url: `/days/${date}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<DayScore>) => response.data,
      // Optimistic: the tick shows at once in every cached range that holds this day; the scores and
      // streaks catch up when the server answers. A failed save puts everything back.
      async onQueryStarted({ date, data }, { dispatch, getState, queryFulfilled }) {
        const patches = streaksApi.util
          .selectCachedArgsForQuery(getState() as never, 'getDays')
          .filter((a) => a.from <= date && date <= a.to)
          .map((args) =>
            dispatch(
              streaksApi.util.updateQueryData('getDays', args, (list) => {
                const day = list.find((d) => d.date === date);
                if (!day) return;
                if (data.plan !== undefined) day.plan = data.plan;
                if (data.notes !== undefined) day.notes = data.notes;
                if (data.wellSpent !== undefined) day.wellSpent = data.wellSpent;
                for (const [key, status] of Object.entries(data.entries ?? {})) {
                  if (status === null) delete day.entries[Number(key)];
                  else day.entries[Number(key)] = status;
                }
              })
            )
          );
        try {
          await queryFulfilled;
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
      invalidatesTags: ['StreakDay'],
    }),

    // ─── Reports ───
    getSummary: builder.query<StreaksSummary, void>({
      query: () => '/summary',
      transformResponse: (response: ApiResponse<StreaksSummary>) => response.data,
      providesTags: ['StreakDay', 'StreakConfig'],
    }),

    getWeekly: builder.query<WeeklyReview, void>({
      query: () => '/weekly',
      transformResponse: (response: ApiResponse<WeeklyReview>) => response.data,
      providesTags: ['StreakDay', 'StreakConfig'],
    }),

    getHabitStats: builder.query<HabitStats, number>({
      query: (id) => `/habits/${id}/stats`,
      transformResponse: (response: ApiResponse<HabitStats>) => response.data,
      providesTags: ['StreakDay', 'StreakConfig'],
    }),

    // ─── LeetCode ───
    getLeetCode: builder.query<LeetCodeData, void>({
      query: () => '/leetcode',
      transformResponse: (response: ApiResponse<LeetCodeData>) => response.data,
      providesTags: ['LeetCode'],
    }),

    createLeetCode: builder.mutation<LeetCodeEntry, LeetCodeFormData>({
      query: (body) => ({ url: '/leetcode', method: 'POST', body }),
      transformResponse: (response: ApiResponse<LeetCodeEntry>) => response.data,
      invalidatesTags: ['LeetCode'],
    }),

    updateLeetCode: builder.mutation<LeetCodeEntry, { id: number; data: Partial<LeetCodeFormData> }>({
      query: ({ id, data }) => ({ url: `/leetcode/${id}`, method: 'PUT', body: data }),
      transformResponse: (response: ApiResponse<LeetCodeEntry>) => response.data,
      invalidatesTags: ['LeetCode'],
    }),

    deleteLeetCode: builder.mutation<void, number>({
      query: (id) => ({ url: `/leetcode/${id}`, method: 'DELETE' }),
      invalidatesTags: ['LeetCode'],
    }),

    // ─── Import ───
    importStreaks: builder.mutation<StreaksImportResult, { file: File; overwriteSettings: boolean }>({
      query: ({ file, overwriteSettings }) => {
        const body = new FormData();
        body.append('file', file);
        return { url: `/data/import?overwriteSettings=${overwriteSettings}`, method: 'POST', body };
      },
      transformResponse: (response: ApiResponse<StreaksImportResult>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay', 'LeetCode'],
    }),

    // Full lossless backup: replaces every Streaks row (the server asks for confirm=replace and saves a snapshot first)
    restoreStreaksBackup: builder.mutation<{ habits: number; days: number; entries: number; leetcode: number; snapshot: string | null }, File>({
      query: (file) => {
        const body = new FormData();
        body.append('file', file);
        return { url: '/data/restore?confirm=replace', method: 'POST', body };
      },
      transformResponse: (response: ApiResponse<{ habits: number; days: number; entries: number; leetcode: number; snapshot: string | null }>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay', 'LeetCode'],
    }),

    previewJsonImport: builder.mutation<JsonPreviewHabit[], File>({
      query: (file) => {
        const body = new FormData();
        body.append('file', file);
        return { url: '/data/import-json/preview', method: 'POST', body };
      },
      transformResponse: (response: ApiResponse<JsonPreviewHabit[]>) => response.data,
    }),

    importJson: builder.mutation<JsonImportResult, { file: File; mapping: JsonMappingItem[] }>({
      query: ({ file, mapping }) => {
        const body = new FormData();
        body.append('file', file);
        body.append('mapping', JSON.stringify(mapping));
        return { url: '/data/import-json', method: 'POST', body };
      },
      transformResponse: (response: ApiResponse<JsonImportResult>) => response.data,
      invalidatesTags: ['StreakConfig', 'StreakDay'],
    }),
  }),
});

export const {
  useGetConfigQuery,
  useUpdateSettingsMutation,
  useCreateHabitMutation,
  useUpdateHabitMutation,
  useReorderHabitsMutation,
  useDeleteHabitMutation,
  useGetDaysQuery,
  useSaveDayMutation,
  useGetSummaryQuery,
  useGetWeeklyQuery,
  useGetHabitStatsQuery,
  useGetLeetCodeQuery,
  useCreateLeetCodeMutation,
  useUpdateLeetCodeMutation,
  useDeleteLeetCodeMutation,
  useImportStreaksMutation,
  usePreviewJsonImportMutation,
  useRestoreStreaksBackupMutation,
  useImportJsonMutation,
} = streaksApi;

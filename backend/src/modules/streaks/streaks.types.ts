import { z } from 'zod';
import { ymdSchema } from '../../shared/utils/dateText';

const ymd = ymdSchema;

export const updateSettingsSchema = z.object({
  startDate: ymd.optional(),
  productiveThreshold: z.number().gt(0).max(1).optional(),
  planCThreshold: z.number().gt(0).max(1).optional(),
  weeklyGoal: z.number().int().min(1).max(7).optional(),
  foodNeeded: z.number().int().min(0).max(10).optional(),
  bodyNeeded: z.number().int().min(0).max(10).optional(),
  brainNeeded: z.number().int().min(0).max(10).optional(),
  gateEasy: z.number().int().min(0).optional(),
  gateTotal: z.number().int().min(0).optional(),
  gateMedium: z.number().int().min(0).optional(),
});

export const habitGroupSchema = z.enum(['ANCHOR', 'FOOD', 'BODY', 'BRAIN']);

export const createHabitSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  group: habitGroupSchema,
  startDate: ymd.nullable().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).nullable().optional(),
  weeklyTarget: z.number().int().min(1).max(6).nullable().optional(),
});

export const updateHabitSchema = z.object({
  name: z.string().trim().min(1).optional(),
  group: habitGroupSchema.optional(),
  startDate: ymd.nullable().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).nullable().optional(),
  weeklyTarget: z.number().int().min(1).max(6).nullable().optional(),
  archived: z.boolean().optional(),
});

export const reorderHabitsSchema = z.object({
  ids: z.array(z.number().int()).min(1),
});

export const saveDaySchema = z.object({
  plan: z.enum(['A', 'B', 'C']).optional(),
  notes: z.string().nullable().optional(),
  wellSpent: z.boolean().optional(),
  // habitId -> DONE | NA, or null to clear (= missed)
  entries: z.record(z.string().regex(/^\d+$/), z.enum(['DONE', 'NA']).nullable()).optional(),
});

export const daysQuerySchema = z.object({
  from: ymd,
  to: ymd,
});

export const dateParamSchema = ymd;

const leetCodeBase = {
  date: ymd,
  problem: z.string().trim().min(1, 'Problem is required'),
  link: z.string().nullable().optional(),
  pattern: z.string().nullable().optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  minutes: z.number().int().min(0).nullable().optional(),
  solvedSolo: z.boolean().optional(),
  redoDone: z.boolean().optional(),
  notes: z.string().nullable().optional(),
};

export const createLeetCodeSchema = z.object(leetCodeBase);
export const updateLeetCodeSchema = z.object(leetCodeBase).partial();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type SaveDayInput = z.infer<typeof saveDaySchema>;
export type CreateLeetCodeInput = z.infer<typeof createLeetCodeSchema>;
export type UpdateLeetCodeInput = z.infer<typeof updateLeetCodeSchema>;

import { z } from 'zod';
import { ymdSchema } from '../../shared/utils/dateText';
import { HABIT_AUTO_RULES, SICK_REASONS, STATUSES } from './ibs.engine';

const ymd = ymdSchema;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm');
const scale10 = z.number().int().min(0).max(10);

export const MEAL_KINDS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK', 'DRINK'] as const;
export const TRIGGER_CATEGORIES = ['FOOD', 'DRINK', 'OTHER'] as const;

export const dateParamSchema = ymd;

export const rangeQuerySchema = z.object({ from: ymd, to: ymd });
export const bristolQuerySchema = z.object({
  from: ymd,
  to: ymd,
  heat: z.enum(['worst', 'avg']).optional(),
});

// Manual daily marks. All fields optional so a partial update only touches what was sent.
export const saveDaySchema = z.object({
  status: z.enum(STATUSES).nullable().optional(),
  sickReason: z.enum(SICK_REASONS).nullable().optional(),
  fever: z.boolean().optional(),
  vomiting: z.boolean().optional(),
  tookMedication: z.boolean().optional(),
  bloating: scale10.nullable().optional(),
  painMax: scale10.nullable().optional(),
  notes: z.string().nullable().optional(),
});

export const createMovementSchema = z.object({
  date: ymd,
  time: hhmm.nullable().optional(),
  bristol: z.number().int().min(1).max(7),
  urgency: z.number().int().min(0).max(3).optional(),
  pain: scale10.nullable().optional(),
  blood: z.boolean().optional(),
  mucus: z.boolean().optional(),
  notes: z.string().nullable().optional(),
});
export const updateMovementSchema = createMovementSchema.partial();

export const createMealSchema = z.object({
  date: ymd,
  time: hhmm.nullable().optional(),
  kind: z.enum(MEAL_KINDS),
  description: z.string().trim().optional(),
  triggerIds: z.array(z.number().int()).optional(),
});
export const updateMealSchema = createMealSchema.partial();

export const createMedicationSchema = z.object({
  date: ymd,
  time: hhmm.nullable().optional(),
  name: z.string().trim().min(1, 'Name is required').max(80),
  dose: z.string().trim().max(60).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});
export const updateMedicationSchema = createMedicationSchema.partial();

export const createTriggerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  category: z.enum(TRIGGER_CATEGORIES).optional(),
});
export const updateTriggerSchema = z.object({
  name: z.string().trim().min(1).optional(),
  category: z.enum(TRIGGER_CATEGORIES).optional(),
  archived: z.boolean().optional(),
});

const habitAuto = z.enum(HABIT_AUTO_RULES).nullable();
export const createHabitSchema = z.object({ name: z.string().trim().min(1, 'Name is required'), auto: habitAuto.optional() });
export const updateHabitSchema = z.object({
  name: z.string().trim().min(1).optional(),
  archived: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  auto: habitAuto.optional(),
});
export const habitCheckSchema = z.object({ done: z.boolean() });

// Import file (JSON). Lenient on optional fields so older exports still load.
export const importFileSchema = z.object({
  triggers: z.array(z.object({ name: z.string().min(1), category: z.enum(TRIGGER_CATEGORIES).optional() })).default([]),
  habits: z.array(z.object({ name: z.string().min(1), archived: z.boolean().optional(), auto: habitAuto.optional() })).default([]),
  habitChecks: z.array(z.object({ date: ymd, habit: z.string().min(1), done: z.boolean().optional() })).default([]),
  days: z
    .array(
      z.object({
        date: ymd,
        status: z.enum(STATUSES).nullable().optional(),
        sickReason: z.enum(SICK_REASONS).nullable().optional(),
        fever: z.boolean().optional(),
        vomiting: z.boolean().optional(),
        tookMedication: z.boolean().optional(),
        bloating: scale10.nullable().optional(),
        painMax: scale10.nullable().optional(),
        notes: z.string().nullable().optional(),
      })
    )
    .default([]),
  movements: z
    .array(
      z.object({
        date: ymd,
        time: hhmm.nullable().optional(),
        bristol: z.number().int().min(1).max(7),
        urgency: z.number().int().min(0).max(3).optional(),
        pain: scale10.nullable().optional(),
        blood: z.boolean().optional(),
        mucus: z.boolean().optional(),
        notes: z.string().nullable().optional(),
      })
    )
    .default([]),
  medications: z
    .array(
      z.object({
        date: ymd,
        time: hhmm.nullable().optional(),
        name: z.string().trim().min(1).max(80),
        dose: z.string().max(60).nullable().optional(),
        notes: z.string().max(300).nullable().optional(),
      })
    )
    .default([]),
  meals: z
    .array(
      z.object({
        date: ymd,
        time: hhmm.nullable().optional(),
        kind: z.enum(MEAL_KINDS),
        description: z.string().optional(),
        triggers: z.array(z.string()).optional(),
      })
    )
    .default([]),
});

export type SaveDayInput = z.infer<typeof saveDaySchema>;
export type CreateMovementInput = z.infer<typeof createMovementSchema>;
export type UpdateMovementInput = z.infer<typeof updateMovementSchema>;
export type CreateMedicationInput = z.infer<typeof createMedicationSchema>;
export type UpdateMedicationInput = z.infer<typeof updateMedicationSchema>;
export type CreateMealInput = z.infer<typeof createMealSchema>;
export type UpdateMealInput = z.infer<typeof updateMealSchema>;
export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;
export type CreateTriggerInput = z.infer<typeof createTriggerSchema>;
export type UpdateTriggerInput = z.infer<typeof updateTriggerSchema>;
export type ImportFile = z.infer<typeof importFileSchema>;

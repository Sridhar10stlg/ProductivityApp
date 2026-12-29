import { z } from 'zod';
import { dateStringSchema } from '../../shared/utils/dateText';
import { REPEAT_UNITS } from './recurrence';
import { completionDetailsSchema } from '../worklog/worklog.types';

const repeatUnit = z.enum(REPEAT_UNITS);
const repeatEvery = z.number().int().min(1).max(99);
const wlText = z.string().max(500).nullable().optional(); // a Workbook detail (nature, account, project, tools)
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must look like 14:30'); // a My Day time slot
const repeatDays = z.string().regex(/^[0-6](,[0-6])*$/, 'Days must look like 1,3,5');

export const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  note: z.string().optional(),
  dueDate: dateStringSchema.optional(),
  priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH']).optional(),
  listId: z.number().int().positive().optional(),
  parentId: z.number().int().positive().optional(), // makes it a sub-task (of a task) or a step (of a sub-task)
  important: z.boolean().optional(),
  myDay: z.boolean().optional(),
  startTime: clockTime.nullable().optional(),
  endTime: clockTime.nullable().optional(),
  repeatUnit: repeatUnit.optional(),
  repeatEvery: repeatEvery.optional(),
  repeatDays: repeatDays.optional(),
  wlNature: wlText,
  wlAccount: wlText,
  wlProject: wlText,
  wlTools: wlText,
});

export const updateTaskSchema = z.object({
  title: z.string().min(1).optional(),
  note: z.string().nullable().optional(),
  completed: z.boolean().optional(),
  completeChildren: z.boolean().optional(), // with completed: true, also completes every open sub-task and step under it
  important: z.boolean().optional(),
  myDay: z.boolean().optional(),
  startTime: clockTime.nullable().optional(), // null = no time slot
  endTime: clockTime.nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH']).optional(),
  listId: z.number().int().positive().nullable().optional(), // null = take the task out of its list
  sortOrder: z.number().int().optional(),
  repeatUnit: repeatUnit.nullable().optional(), // null = stop repeating
  repeatEvery: repeatEvery.optional(),
  repeatDays: repeatDays.nullable().optional(),
  wlNature: wlText,
  wlAccount: wlText,
  wlProject: wlText,
  wlTools: wlText,
  worklog: completionDetailsSchema.optional(), // with completed: true, the Workbook details asked for when ticking it
});

export const reorderTasksSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(1000),
});

export const taskQuerySchema = z.object({
  view: z.enum(['myday', 'important', 'planned', 'all']).optional(),
  listId: z.string().optional(),
  completed: z.string().optional(),
  q: z.string().trim().max(100).optional(), // search text: matches ticket id, title and note across every level, list and status
  topLevelOnly: z.string().optional(), // "true" = tasks only, no sub-tasks or steps
});

export const createSubTaskSchema = z.object({
  title: z.string().min(1, 'Title is required'),
});

export const updateSubTaskSchema = z.object({
  title: z.string().min(1).optional(),
  completed: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type TaskQuery = z.infer<typeof taskQuerySchema>;
export type CreateSubTaskInput = z.infer<typeof createSubTaskSchema>;
export type UpdateSubTaskInput = z.infer<typeof updateSubTaskSchema>;

import { z } from 'zod';
import { dateStringSchema } from '../../shared/utils/dateText';

export const updateWorklogSchema = z.object({
  date: dateStringSchema.nullable().optional(),
  natureOfWork: z.string().nullable().optional(),
  account: z.string().nullable().optional(),
  projectWork: z.string().nullable().optional(),
  importantTasksFeatures: z.string().nullable().optional(),
  toolsTechSkills: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
  attachments: z.string().nullable().optional(),
  priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH']).optional(),
  rowColor: z.enum(['gold', 'red']).nullable().optional(),
  status: z.string().max(120).nullable().optional(),
  achievement: z.boolean().optional(),
});

export const createWorklogSchema = z.object({
  date: dateStringSchema.nullable(), // null = no day recorded
  natureOfWork: z.string().nullable().optional(),
  account: z.string().nullable().optional(),
  projectWork: z.string().nullable().optional(),
  importantTasksFeatures: z.string().nullable().optional(),
  toolsTechSkills: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
  attachments: z.string().nullable().optional(),
  priority: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH']).optional(),
  rowColor: z.enum(['gold', 'red']).nullable().optional(),
  status: z.string().max(120).nullable().optional(),
  achievement: z.boolean().optional(),
  sourceType: z.enum(['TASK', 'SUBTASK', 'STEP', 'MANUAL']).optional(),
  sourceId: z.number().int().positive().nullable().optional(),
});

export const worklogQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

// What the To-Do page sends along with "completed": the workbook details asked for at that moment
export const completionDetailsSchema = z.object({
  date: dateStringSchema.optional(),
  natureOfWork: z.string().max(120).nullable().optional(),
  account: z.string().max(120).nullable().optional(),
  projectWork: z.string().max(120).nullable().optional(),
  toolsTechSkills: z.string().max(500).nullable().optional(),
  status: z.string().max(120).nullable().optional(),
  remarks: z.string().max(2000).nullable().optional(),
  achievement: z.boolean().optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const dashboardQuerySchema = z.object({
  month: z.string().regex(/^(\d{4}-\d{2}|All)$/).optional(),
  account: z.string().max(120).optional(),
});

export type CompletionDetails = z.infer<typeof completionDetailsSchema>;
export type CreateWorklogInput = z.infer<typeof createWorklogSchema>;
export type UpdateWorklogInput = z.infer<typeof updateWorklogSchema>;
export type WorklogQuery = z.infer<typeof worklogQuerySchema>;

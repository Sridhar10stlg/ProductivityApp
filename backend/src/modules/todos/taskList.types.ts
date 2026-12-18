import { z } from 'zod';

// Ticket prefix of a list: 2-5 letters, stored upper case (tickets look like PER-12)
const keyPrefix = z.string().trim().regex(/^[A-Za-z]{2,5}$/, 'Prefix must be 2 to 5 letters').transform((v) => v.toUpperCase());

export const createTaskListSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  icon: z.string().optional(),
  color: z.string().optional(),
  keyPrefix: keyPrefix.optional(),
});

export const updateTaskListSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60).optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  sortOrder: z.number().int().optional(),
  keyPrefix: keyPrefix.optional(),
});

export type CreateTaskListInput = z.infer<typeof createTaskListSchema>;
export type UpdateTaskListInput = z.infer<typeof updateTaskListSchema>;

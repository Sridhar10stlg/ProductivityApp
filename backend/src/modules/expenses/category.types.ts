import { z } from 'zod';

const name = z.string().trim().min(1, 'Name is required').max(60);

export const createCategorySchema = z.object({
  name,
  type: z.enum(['EXPENSE', 'INCOME']),
  icon: z.string().max(60).optional(),
  color: z.string().max(20).optional(),
});

// A category's type is fixed once transactions use it, so it cannot be changed here
export const updateCategorySchema = createCategorySchema.omit({ type: true }).partial();

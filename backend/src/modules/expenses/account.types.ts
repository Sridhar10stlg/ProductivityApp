import { z } from 'zod';

const name = z.string().trim().min(1, 'Name is required').max(60);

export const createAccountSchema = z.object({
  name,
  icon: z.string().max(60).optional(),
  color: z.string().max(20).optional(),
  openingBalance: z.number().finite().optional(),
});

export const updateAccountSchema = createAccountSchema.partial();

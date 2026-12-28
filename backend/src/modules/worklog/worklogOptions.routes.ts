import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/middleware/asyncHandler';
import { parseId } from '../../shared/utils/params';
import { createOption, deleteOption, getOptions, OPTION_KINDS, renameOption } from './worklogOptions.service';

const createSchema = z.object({
  kind: z.enum(OPTION_KINDS),
  value: z.string(),
  parentId: z.number().int().positive().nullable().optional(),
});
const renameSchema = z.object({ value: z.string() });

const router = Router();

router.get('/', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await getOptions() });
}));

router.post('/', asyncHandler(async (req, res) => {
  const option = await createOption(createSchema.parse(req.body));
  res.status(201).json({ success: true, data: option });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const option = await renameOption(parseId(req.params.id), renameSchema.parse(req.body).value);
  res.json({ success: true, data: option });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await deleteOption(parseId(req.params.id));
  res.json({ success: true, data: null });
}));

export { router as worklogOptionsRoutes };

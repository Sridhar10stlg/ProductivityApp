import { Router } from 'express';
import { asyncHandler } from '../../shared/middleware/asyncHandler';
import { parseId } from '../../shared/utils/params';
import { createRecurring, deleteRecurring, listRecurring, updateRecurring } from './recurring.service';
import { createRecurringSchema, updateRecurringSchema } from './recurring.types';

const router = Router();

router.get('/', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await listRecurring() });
}));
router.post('/', asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await createRecurring(createRecurringSchema.parse(req.body)) });
}));
router.put('/:id', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await updateRecurring(parseId(req.params.id), updateRecurringSchema.parse(req.body)) });
}));
router.delete('/:id', asyncHandler(async (req, res) => {
  await deleteRecurring(parseId(req.params.id));
  res.json({ success: true });
}));

export { router as recurringRoutes };

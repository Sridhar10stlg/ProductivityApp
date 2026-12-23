import { Router } from 'express';
import { asyncHandler } from '../../shared/middleware/asyncHandler';
import { getFinanceSettings, updateFinanceSettings, updateFinanceSettingsSchema } from './financeSettings.service';

const router = Router();

router.get('/', asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await getFinanceSettings() });
}));
router.put('/', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await updateFinanceSettings(updateFinanceSettingsSchema.parse(req.body)) });
}));

export { router as financeSettingsRoutes };

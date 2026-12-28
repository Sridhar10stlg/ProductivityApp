import { Router } from 'express';
import * as controller from './worklog.controller';
import { asyncHandler } from '../../shared/middleware/asyncHandler';

const router = Router();

router.get('/', asyncHandler(controller.list));
router.get('/search', asyncHandler(controller.search)); // before /:id
router.get('/dashboard', asyncHandler(controller.dashboard));
router.get('/:id', asyncHandler(controller.getById));
router.post('/', asyncHandler(controller.create));
router.put('/:id', asyncHandler(controller.update));
router.delete('/:id', asyncHandler(controller.remove));

export { router as worklogRoutes };

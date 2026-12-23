import { Router } from 'express';
import * as controller from './ibs.controller';
import { asyncHandler } from '../../shared/middleware/asyncHandler';

const router = Router();

router.get('/reference', asyncHandler(controller.reference));

// Days: the manual daily marks plus that day's movements, meals and computed gut score
router.get('/days', asyncHandler(controller.listDays));
router.get('/days/:date', asyncHandler(controller.getDay));
router.put('/days/:date', asyncHandler(controller.saveDay));
router.put('/days/:date/habits/:habitId', asyncHandler(controller.setHabitCheck));

router.post('/movements', asyncHandler(controller.createMovement));
router.put('/movements/:id', asyncHandler(controller.updateMovement));
router.delete('/movements/:id', asyncHandler(controller.deleteMovement));

router.post('/meals', asyncHandler(controller.createMeal));
router.put('/meals/:id', asyncHandler(controller.updateMeal));
router.delete('/meals/:id', asyncHandler(controller.deleteMeal));

router.get('/medications/names', asyncHandler(controller.medicationNames));
router.post('/medications', asyncHandler(controller.createMedication));
router.put('/medications/:id', asyncHandler(controller.updateMedication));
router.delete('/medications/:id', asyncHandler(controller.deleteMedication));

router.get('/triggers', asyncHandler(controller.listTriggers));
router.post('/triggers', asyncHandler(controller.createTrigger));
router.put('/triggers/:id', asyncHandler(controller.updateTrigger));
router.delete('/triggers/:id', asyncHandler(controller.deleteTrigger));

router.get('/habits', asyncHandler(controller.listHabits));
router.post('/habits', asyncHandler(controller.createHabit));
router.put('/habits/:id', asyncHandler(controller.updateHabit));
router.delete('/habits/:id', asyncHandler(controller.deleteHabit));

router.get('/summary', asyncHandler(controller.summary));
router.get('/bristol', asyncHandler(controller.bristol));
router.get('/insights', asyncHandler(controller.insights));

export { router as ibsRoutes };

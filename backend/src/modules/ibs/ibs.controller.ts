import { Request, Response } from 'express';
import * as service from './ibs.service';
import {
  bristolQuerySchema,
  createHabitSchema,
  createMealSchema,
  createMedicationSchema,
  updateMedicationSchema,
  createMovementSchema,
  createTriggerSchema,
  dateParamSchema,
  habitCheckSchema,
  rangeQuerySchema,
  saveDaySchema,
  updateHabitSchema,
  updateMealSchema,
  updateMovementSchema,
  updateTriggerSchema,
} from './ibs.types';
import { HttpError } from '../../shared/utils/httpError';

const idOf = (req: Request) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) throw HttpError.badRequest('Invalid id');
  return id;
};

export async function reference(_req: Request, res: Response) {
  res.json({ success: true, data: service.getReference() });
}

// ─── Days ───────────────────────────────────────────────────

export async function listDays(req: Request, res: Response) {
  const { from, to } = rangeQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.getDays(from, to) });
}

export async function getDay(req: Request, res: Response) {
  const date = dateParamSchema.parse(req.params.date);
  res.json({ success: true, data: await service.getDay(date) });
}

export async function saveDay(req: Request, res: Response) {
  const date = dateParamSchema.parse(req.params.date);
  const data = saveDaySchema.parse(req.body);
  res.json({ success: true, data: await service.saveDay(date, data) });
}

// ─── Movements ──────────────────────────────────────────────

export async function createMovement(req: Request, res: Response) {
  const data = createMovementSchema.parse(req.body);
  res.status(201).json({ success: true, data: await service.createMovement(data) });
}

export async function updateMovement(req: Request, res: Response) {
  const data = updateMovementSchema.parse(req.body);
  res.json({ success: true, data: await service.updateMovement(idOf(req), data) });
}

export async function deleteMovement(req: Request, res: Response) {
  await service.deleteMovement(idOf(req));
  res.json({ success: true });
}

// ─── Meals ──────────────────────────────────────────────────

export async function createMeal(req: Request, res: Response) {
  const data = createMealSchema.parse(req.body);
  res.status(201).json({ success: true, data: await service.createMeal(data) });
}

export async function updateMeal(req: Request, res: Response) {
  const data = updateMealSchema.parse(req.body);
  res.json({ success: true, data: await service.updateMeal(idOf(req), data) });
}

export async function deleteMeal(req: Request, res: Response) {
  await service.deleteMeal(idOf(req));
  res.json({ success: true });
}

// ─── Medication ─────────────────────────────────────────────

export async function createMedication(req: Request, res: Response) {
  const data = createMedicationSchema.parse(req.body);
  res.status(201).json({ success: true, data: await service.createMedication(data) });
}

export async function updateMedication(req: Request, res: Response) {
  const data = updateMedicationSchema.parse(req.body);
  res.json({ success: true, data: await service.updateMedication(idOf(req), data) });
}

export async function deleteMedication(req: Request, res: Response) {
  await service.deleteMedication(idOf(req));
  res.json({ success: true });
}

export async function medicationNames(_req: Request, res: Response) {
  res.json({ success: true, data: await service.medicationNames() });
}

// ─── Triggers ───────────────────────────────────────────────

export async function listTriggers(_req: Request, res: Response) {
  res.json({ success: true, data: await service.listTriggers() });
}

export async function createTrigger(req: Request, res: Response) {
  const data = createTriggerSchema.parse(req.body);
  res.status(201).json({ success: true, data: await service.createTrigger(data) });
}

export async function updateTrigger(req: Request, res: Response) {
  const data = updateTriggerSchema.parse(req.body);
  res.json({ success: true, data: await service.updateTrigger(idOf(req), data) });
}

export async function deleteTrigger(req: Request, res: Response) {
  await service.deleteTrigger(idOf(req));
  res.json({ success: true });
}

// ─── Food habits ────────────────────────────────────────────

export async function listHabits(_req: Request, res: Response) {
  res.json({ success: true, data: await service.listHabits() });
}

export async function createHabit(req: Request, res: Response) {
  const data = createHabitSchema.parse(req.body);
  res.status(201).json({ success: true, data: await service.createHabit(data) });
}

export async function updateHabit(req: Request, res: Response) {
  const data = updateHabitSchema.parse(req.body);
  res.json({ success: true, data: await service.updateHabit(idOf(req), data) });
}

export async function deleteHabit(req: Request, res: Response) {
  await service.deleteHabit(idOf(req));
  res.json({ success: true });
}

export async function setHabitCheck(req: Request, res: Response) {
  const date = dateParamSchema.parse(req.params.date);
  const habitId = parseInt(req.params.habitId, 10);
  if (Number.isNaN(habitId)) throw HttpError.badRequest('Invalid id');
  const { done } = habitCheckSchema.parse(req.body);
  res.json({ success: true, data: await service.setHabitCheck(date, habitId, done) });
}

// ─── Reports ────────────────────────────────────────────────

export async function summary(req: Request, res: Response) {
  const { from, to } = rangeQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.getSummary(from, to) });
}

export async function bristol(req: Request, res: Response) {
  const { from, to, heat } = bristolQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.getBristol(from, to, heat) });
}

export async function insights(req: Request, res: Response) {
  const { from, to } = rangeQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.getInsights(from, to) });
}

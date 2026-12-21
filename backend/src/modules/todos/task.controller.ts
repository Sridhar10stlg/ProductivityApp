import { Request, Response } from 'express';
import * as service from './task.service';
import { reorderTasksSchema, createTaskSchema, updateTaskSchema, taskQuerySchema, createSubTaskSchema, updateSubTaskSchema } from './task.types';
import { parseId } from '../../shared/utils/params';

export async function list(req: Request, res: Response) {
  const query = taskQuerySchema.parse(req.query);
  const tasks = await service.getTasks(query);
  res.json({ success: true, data: tasks });
}

export async function reorder(req: Request, res: Response) {
  const { ids } = reorderTasksSchema.parse(req.body);
  await service.reorderTasks(ids);
  res.json({ success: true, data: null });
}

export async function getByKey(req: Request, res: Response) {
  const task = await service.getTaskByKey(req.params.key);
  if (!task) {
    res.status(404).json({ success: false, error: 'No task with that ticket id' });
    return;
  }
  res.json({ success: true, data: task });
}

export async function getById(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const task = await service.getTaskById(id);
  if (!task) {
    res.status(404).json({ success: false, error: 'Task not found' });
    return;
  }
  res.json({ success: true, data: task });
}

export async function create(req: Request, res: Response) {
  const data = createTaskSchema.parse(req.body);
  const task = await service.createTask(data);
  res.status(201).json({ success: true, data: task });
}

export async function update(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = updateTaskSchema.parse(req.body);
  const task = await service.updateTask(id, data);
  res.json({ success: true, data: task });
}

export async function remove(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await service.deleteTask(id);
  res.json({ success: true, data: null });
}

export async function stats(_req: Request, res: Response) {
  const data = await service.getStats();
  res.json({ success: true, data });
}

// ─── Sub-tasks ──────────────────────────────────────

export async function createSubTask(req: Request, res: Response) {
  const taskId = parseId(req.params.taskId);
  const data = createSubTaskSchema.parse(req.body);
  const subtask = await service.createSubTask(taskId, data);
  res.status(201).json({ success: true, data: subtask });
}

export async function updateSubTask(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = updateSubTaskSchema.parse(req.body);
  const subtask = await service.updateSubTask(id, data);
  res.json({ success: true, data: subtask });
}

export async function deleteSubTask(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await service.deleteSubTask(id);
  res.json({ success: true, data: null });
}

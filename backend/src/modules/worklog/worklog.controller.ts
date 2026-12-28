import { Request, Response } from 'express';
import * as service from './worklog.service';
import { createWorklogSchema, dashboardQuerySchema, searchQuerySchema, updateWorklogSchema, worklogQuerySchema } from './worklog.types';
import { parseId } from '../../shared/utils/params';

export async function list(req: Request, res: Response) {
  const query = worklogQuerySchema.parse(req.query);
  const entries = await service.getWorklogs(query);
  res.json({ success: true, data: entries });
}

export async function search(req: Request, res: Response) {
  const { q, limit } = searchQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.searchWorklogs(q, limit) });
}

export async function dashboard(req: Request, res: Response) {
  const { month, account } = dashboardQuerySchema.parse(req.query);
  res.json({ success: true, data: await service.getDashboard(month, account) });
}

export async function getById(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const entry = await service.getWorklogById(id);
  if (!entry) {
    res.status(404).json({ success: false, error: 'Worklog entry not found' });
    return;
  }
  res.json({ success: true, data: entry });
}

export async function create(req: Request, res: Response) {
  const data = createWorklogSchema.parse(req.body);
  const entry = await service.createWorklog(data);
  res.status(201).json({ success: true, data: entry });
}

export async function update(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = updateWorklogSchema.parse(req.body);
  const entry = await service.updateWorklog(id, data);
  res.json({ success: true, data: entry });
}

export async function remove(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await service.deleteWorklog(id);
  res.json({ success: true, data: null });
}

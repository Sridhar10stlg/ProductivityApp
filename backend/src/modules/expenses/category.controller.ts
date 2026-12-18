import { Request, Response } from 'express';
import { z } from 'zod';
import { createCategorySchema, updateCategorySchema } from './category.types';
import * as categoryService from './category.service';
import { parseId } from '../../shared/utils/params';

export async function list(req: Request, res: Response) {
  const type = z.enum(['EXPENSE', 'INCOME']).optional().parse(req.query.type);
  const categories = await categoryService.getAllCategories(type);
  res.json({ success: true, data: categories });
}

export async function create(req: Request, res: Response) {
  const data = createCategorySchema.parse(req.body);
  const category = await categoryService.createCategory(data);
  res.status(201).json({ success: true, data: category });
}

export async function update(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = updateCategorySchema.parse(req.body);
  const category = await categoryService.updateCategory(id, data);
  res.json({ success: true, data: category });
}

export async function remove(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await categoryService.deleteCategory(id);
  res.json({ success: true, data: null });
}

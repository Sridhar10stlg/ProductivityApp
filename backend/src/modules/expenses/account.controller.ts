import { Request, Response } from 'express';
import { createAccountSchema, updateAccountSchema } from './account.types';
import * as accountService from './account.service';
import { parseId } from '../../shared/utils/params';

export async function list(_req: Request, res: Response) {
  const accounts = await accountService.getAllAccounts();
  res.json({ success: true, data: accounts });
}

export async function create(req: Request, res: Response) {
  const data = createAccountSchema.parse(req.body);
  const account = await accountService.createAccount(data);
  res.status(201).json({ success: true, data: account });
}

export async function update(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = updateAccountSchema.parse(req.body);
  const account = await accountService.updateAccount(id, data);
  res.json({ success: true, data: account });
}

export async function remove(req: Request, res: Response) {
  const id = parseId(req.params.id);
  await accountService.deleteAccount(id);
  res.json({ success: true, data: null });
}

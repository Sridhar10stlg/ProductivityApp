import { Request, Response, NextFunction } from 'express';
import { exportJson, importJson } from './ibsImportExport.service';

export async function handleExport(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await exportJson();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=ibs-tracker-export.json');
    res.send(JSON.stringify(data));
  } catch (error) {
    next(error);
  }
}

export async function handleImport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
    res.json({ success: true, data: await importJson(req.file.buffer) });
  } catch (error) {
    next(error);
  }
}

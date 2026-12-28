import { Request, Response, NextFunction } from 'express';
import { exportJson, importJson } from './ibsImportExport.service';
import { exportXlsx, exportCsv } from './ibsSheetExport.service';
import { ymdSchema } from '../../shared/utils/dateText';
import { HttpError } from '../../shared/utils/httpError';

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
    res.json({ success: true, data: await importJson(req.file.buffer, req.query.preview === 'true') });
  } catch (error) {
    next(error);
  }
}

// Spreadsheet export for a date range: GET /ibs/data/export-sheet?format=xlsx|csv&from=YYYY-MM-DD&to=YYYY-MM-DD
export async function handleSheetExport(req: Request, res: Response, next: NextFunction) {
  try {
    const format = (req.query.format as string) || 'xlsx';
    if (format !== 'xlsx' && format !== 'csv') throw HttpError.badRequest('Format must be xlsx or csv');
    const pick = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    const from = pick(req.query.from);
    const to = pick(req.query.to);
    for (const d of [from, to]) if (d && !ymdSchema.safeParse(d).success) throw HttpError.badRequest('Dates must be real days like 2027-03-31');
    if (from && to && from > to) throw HttpError.badRequest('From must be on or before To');

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=ibs-days.csv');
      res.send(await exportCsv({ from, to }));
    } else {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=ibs-log.xlsx');
      res.send(await exportXlsx({ from, to }));
    }
  } catch (error) {
    next(error);
  }
}

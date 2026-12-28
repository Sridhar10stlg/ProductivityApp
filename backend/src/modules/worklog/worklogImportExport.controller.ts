import { Request, Response, NextFunction } from 'express';
import { ExportFilter, exportToExcel, exportToJson, exportToCsv, importWorklog } from './worklogImportExport.service';

export async function handleExport(req: Request, res: Response, next: NextFunction) {
  try {
    const format = (req.query.format as string) || 'xlsx';
    const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
    const priority = str(req.query.priority);
    if (priority && !['NONE', 'LOW', 'MEDIUM', 'HIGH'].includes(priority)) {
      return res.status(400).json({ success: false, error: 'Invalid priority' });
    }
    const filter: ExportFilter = {
      from: str(req.query.from),
      to: str(req.query.to),
      q: str(req.query.q),
      priority,
      account: str(req.query.account),
      noAccount: req.query.noAccount === 'true',
      nature: str(req.query.nature),
      status: str(req.query.status),
      achievement: req.query.achievement === 'true',
      incomplete: req.query.incomplete === 'true',
    };
    for (const d of [filter.from, filter.to]) {
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        return res.status(400).json({ success: false, error: 'Dates must be YYYY-MM-DD' });
      }
    }

    switch (format) {
      case 'xlsx': {
        const buffer = await exportToExcel(filter);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=workbook-export.xlsx');
        res.send(buffer);
        break;
      }
      case 'json': {
        const json = await exportToJson(filter);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=worklog-export.json');
        res.send(json);
        break;
      }
      case 'csv': {
        const csv = await exportToCsv(filter);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=worklog-export.csv');
        res.send(csv);
        break;
      }
      default:
        res.status(400).json({ success: false, error: 'Unsupported format. Use xlsx, json, or csv.' });
    }
  } catch (error) {
    next(error);
  }
}

export async function handleImport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const name = req.file.originalname.toLowerCase();
    let format: 'xlsx' | 'json' | 'csv';

    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      format = 'xlsx';
    } else if (name.endsWith('.json')) {
      format = 'json';
    } else if (name.endsWith('.csv')) {
      format = 'csv';
    } else {
      return res.status(400).json({ success: false, error: 'Unsupported format. Use Excel (.xlsx), JSON, or CSV.' });
    }

    const result = await importWorklog(req.file.buffer, format, req.query.preview === 'true');
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

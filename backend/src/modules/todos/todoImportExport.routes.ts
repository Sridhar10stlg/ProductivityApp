import { Router } from 'express';
import multer from 'multer';
import { HttpError } from '../../shared/utils/httpError';
import { handleImport, handleExport } from './todoImportExport.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(HttpError.badRequest("PDF import has been removed. Export your list from Microsoft To Do to Excel or CSV, or use this app's own JSON, Excel or CSV export."));
      return;
    }
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/json',
      'text/csv',
      'text/plain',
    ];
    const ext = file.originalname.toLowerCase();
    if (
      allowed.includes(file.mimetype) ||
      ext.endsWith('.xlsx') ||
      ext.endsWith('.xls') ||
      ext.endsWith('.json') ||
      ext.endsWith('.csv')
    ) {
      cb(null, true);
    } else {
      cb(HttpError.badRequest('Supported formats: Excel (.xlsx), JSON, CSV'));
    }
  },
});

const router = Router();

router.post('/import', upload.single('file'), handleImport);
router.get('/export', handleExport);

export const todoImportExportRoutes = router;

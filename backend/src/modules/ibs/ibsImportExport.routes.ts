import { Router } from 'express';
import multer from 'multer';
import { HttpError } from '../../shared/utils/httpError';
import { handleExport, handleImport, handleSheetExport } from './ibsImportExport.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.json')) cb(null, true);
    else cb(HttpError.badRequest('Supported format: JSON (.json)'));
  },
});

const router = Router();

router.get('/export', handleExport);
router.get('/export-sheet', handleSheetExport);
router.post('/import', upload.single('file'), handleImport);

export { router as ibsImportExportRoutes };

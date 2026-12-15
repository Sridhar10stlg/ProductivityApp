import { Router } from 'express';
import multer from 'multer';
import { handleExport, handleImport } from './ibsImportExport.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.json')) cb(null, true);
    else cb(new Error('Supported format: JSON (.json)'));
  },
});

const router = Router();

router.get('/export', handleExport);
router.post('/import', upload.single('file'), handleImport);

export { router as ibsImportExportRoutes };

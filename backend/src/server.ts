import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import { startBackups } from './shared/db/backup';
import { errorHandler } from './shared/middleware/errorHandler';
import { transactionRoutes } from './modules/expenses/transaction.routes';
import { categoryRoutes } from './modules/expenses/category.routes';
import { accountRoutes } from './modules/expenses/account.routes';
import { importExportRoutes } from './modules/expenses/importExport.routes';
import { budgetRoutes } from './modules/expenses/budget.routes';
import { financeSettingsRoutes } from './modules/expenses/financeSettings.routes';
import { recurringRoutes } from './modules/expenses/recurring.routes';
import { ensureGeneratedToday } from './modules/expenses/recurring.service';
import { asyncHandler } from './shared/middleware/asyncHandler';
import { taskListRoutes } from './modules/todos/taskList.routes';
import { taskRoutes } from './modules/todos/task.routes';
import { reminderRoutes } from './modules/todos/reminders.routes';
import { startReminders } from './modules/todos/reminders.service';
import { todoImportExportRoutes } from './modules/todos/todoImportExport.routes';
import { worklogRoutes } from './modules/worklog/worklog.routes';
import { worklogImportExportRoutes } from './modules/worklog/worklogImportExport.routes';
import { worklogOptionsRoutes } from './modules/worklog/worklogOptions.routes';
import { streaksRoutes } from './modules/streaks/streaks.routes';
import { leetCodeRoutes } from './modules/streaks/leetcode.routes';
import { streaksImportExportRoutes } from './modules/streaks/streaksImportExport.routes';
import { ibsRoutes } from './modules/ibs/ibs.routes';
import { ibsImportExportRoutes } from './modules/ibs/ibsImportExport.routes';

const app = express();
const PORT = process.env.PORT || 4000;
// There is no login, so listen on this machine only. Set HOST=0.0.0.0 on purpose if you ever need other devices.
const HOST = process.env.HOST || '127.0.0.1';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

app.use(cors({ origin: CORS_ORIGIN.split(',') }));
app.use(express.json({ limit: '2mb' }));

// API Routes — Finance. Repeating transactions that have come due are written first (at most once a day, see recurring.service.ts)
app.use(
  ['/api/v1/transactions', '/api/v1/accounts', '/api/v1/budgets', '/api/v1/data', '/api/v1/recurring-transactions'],
  asyncHandler(async (_req, _res, next) => {
    await ensureGeneratedToday();
    next();
  })
);
app.use('/api/v1/recurring-transactions', recurringRoutes);
app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/accounts', accountRoutes);
app.use('/api/v1/budgets', budgetRoutes);
app.use('/api/v1/finance-settings', financeSettingsRoutes);
app.use('/api/v1/data', importExportRoutes);

// API Routes — To-Do
app.use('/api/v1/lists', taskListRoutes);
app.use('/api/v1/reminders', reminderRoutes);
app.use('/api/v1/tasks/data', todoImportExportRoutes);
app.use('/api/v1/tasks', taskRoutes);

// API Routes — Worklog
app.use('/api/v1/worklog/data', worklogImportExportRoutes);
app.use('/api/v1/worklog/options', worklogOptionsRoutes); // before /worklog, which has /:id
app.use('/api/v1/worklog', worklogRoutes);

// API Routes — Streaks (/data and /leetcode before the base path)
app.use('/api/v1/streaks/data', streaksImportExportRoutes);
app.use('/api/v1/streaks/leetcode', leetCodeRoutes);
app.use('/api/v1/streaks', streaksRoutes);

// API Routes — IBS Tracker (/data before the base path)
app.use('/api/v1/ibs/data', ibsImportExportRoutes);
app.use('/api/v1/ibs', ibsRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Production mode: when the frontend has been built (`npm run build`), serve it from here so one process runs the whole app.
// Not used in development, where Vite serves the frontend. FRONTEND_DIR overrides the location.
const FRONTEND_DIR = process.env.FRONTEND_DIR || path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(path.join(FRONTEND_DIR, 'index.html'))) {
  app.use(express.static(FRONTEND_DIR));
  // Any other GET that is not an API call is a page route of the single-page app (/todos, /ibs/report, ...)
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
  });
}

// Global error handler (must be last)
app.use(errorHandler);

app.listen(Number(PORT), HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
  if (fs.existsSync(path.join(FRONTEND_DIR, 'index.html'))) console.log(`Serving the built app from ${FRONTEND_DIR}`);
  startBackups();
  startReminders();
});

export default app;

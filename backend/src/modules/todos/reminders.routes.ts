import { Router } from 'express';
import { asyncHandler } from '../../shared/middleware/asyncHandler';
import { HttpError } from '../../shared/utils/httpError';
import { mailSettings } from '../../shared/utils/mailer';
import { reminderStatus, sendTestMail } from './reminders.service';

const router = Router();

// Is e-mail set up, and how many minutes before a slot the reminder goes
router.get('/status', (_req, res) => res.json({ success: true, data: reminderStatus() }));

// Sends one test e-mail so the Gmail settings can be checked
router.post('/test', asyncHandler(async (_req, res) => {
  if (!mailSettings().configured) throw HttpError.badRequest('E-mail is not set up yet: add GMAIL_USER and GMAIL_APP_PASSWORD to backend/.env and restart the server');
  try {
    await sendTestMail();
  } catch (e) {
    throw HttpError.badRequest(`Gmail refused the e-mail: ${e instanceof Error ? e.message : 'unknown error'}`);
  }
  res.json({ success: true, data: { sent: true } });
}));

export { router as reminderRoutes };

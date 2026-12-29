import nodemailer from 'nodemailer';

// Reminder e-mails go through a Gmail account with an app password (a normal password does not work with SMTP).
// backend/.env: GMAIL_USER, GMAIL_APP_PASSWORD, MAIL_TO (defaults to GMAIL_USER). Nothing is sent while these are empty.
// Optional: SMTP_HOST / SMTP_PORT to use another SMTP server with the same user and password.
export function mailSettings() {
  const user = (process.env.GMAIL_USER ?? '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, ''); // Google shows the password in groups of four
  const to = (process.env.MAIL_TO ?? '').trim() || user;
  return { user, pass, to, configured: Boolean(user && pass && to) };
}

export async function sendMail(subject: string, text: string): Promise<void> {
  const { user, pass, to, configured } = mailSettings();
  if (!configured) throw new Error('E-mail is not set up (GMAIL_USER and GMAIL_APP_PASSWORD in backend/.env)');
  // SMTP_HOST (and SMTP_PORT) point it at another mail server instead of Gmail
  const host = (process.env.SMTP_HOST ?? '').trim();
  const port = parseInt(process.env.SMTP_PORT ?? '', 10) || 587;
  const transport = host
    ? nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } })
    : nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transport.sendMail({ from: `ProductivityApp <${user}>`, to, subject, text });
}

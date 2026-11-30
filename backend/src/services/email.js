// Outgoing email (password reset, email verification).
//   SMTP_URL set  -> sent through that SMTP server (e.g. smtps://user:pass@smtp.example.com:465)
//   otherwise     -> stored in the "emailoutbox" collection and shown to
//                    admins under Admin → Outbox, so local setups work
//                    without a mail server.
// Sending never throws to the caller: a mail failure must not reveal whether
// an account exists, and is logged instead.
import mongoose from 'mongoose';

const outboxSchema = new mongoose.Schema(
  {
    to: String,
    subject: String,
    text: String,
    link: String,
    kind: String,
    delivered: { type: String, enum: ['smtp', 'outbox', 'failed'], default: 'outbox' },
    error: String,
  },
  { timestamps: { createdAt: true, updatedAt: false }, capped: { size: 2 * 1024 * 1024, max: 2000 } }
);
export const EmailOutbox = mongoose.model('EmailOutbox', outboxSchema);

let transport = null;
async function smtp() {
  if (!process.env.SMTP_URL) return null;
  if (!transport) {
    const nodemailer = (await import('nodemailer')).default;
    transport = nodemailer.createTransport(process.env.SMTP_URL);
  }
  return transport;
}

export const appUrl = () => String(process.env.PUBLIC_APP_URL || process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');

export async function sendEmail({ to, subject, text, link = '', kind = 'general' }) {
  const t = await smtp().catch(() => null);
  if (!t) {
    await EmailOutbox.create({ to, subject, text, link, kind, delivered: 'outbox' }).catch(() => {});
    console.log(`[email] (no SMTP_URL) stored "${subject}" for ${to.replace(/(.).*@/, '$1***@')} in the admin outbox`);
    return { delivered: 'outbox' };
  }
  try {
    await t.sendMail({ from: process.env.EMAIL_FROM || 'AI Debate Arena <no-reply@localhost>', to, subject, text });
    await EmailOutbox.create({ to, subject, text: '(sent via SMTP)', link: '', kind, delivered: 'smtp' }).catch(() => {});
    return { delivered: 'smtp' };
  } catch (err) {
    console.error('[email] SMTP send failed:', err?.code || err?.message);
    await EmailOutbox.create({ to, subject, text, link, kind, delivered: 'failed', error: String(err?.message || err).slice(0, 300) }).catch(() => {});
    return { delivered: 'failed' };
  }
}

// Outgoing email (password reset, email verification).
//   BREVO_API_KEY set -> sent through Brevo's HTTPS API (works where SMTP ports are blocked)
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

// Brevo transactional email over HTTPS (port 443). Use this on hosts that
// block SMTP ports, such as Render's free plan. Needs BREVO_API_KEY and an
// EMAIL_FROM whose address is a verified sender in Brevo.
function parseFrom(value) {
  const raw = String(value || '').trim().replace(/^"|"$/g, '');
  const m = raw.match(/^(.*)<([^>]+)>$/);
  return m ? { name: m[1].trim() || 'AI Debate Arena', email: m[2].trim() } : { name: 'AI Debate Arena', email: raw };
}

async function sendViaBrevo({ to, subject, text }) {
  const sender = parseFrom(process.env.EMAIL_FROM);
  if (!sender.email) throw new Error('EMAIL_FROM must be set to a verified Brevo sender');
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
}

export async function sendEmail({ to, subject, text, link = '', kind = 'general' }) {
  if (process.env.BREVO_API_KEY) {
    try {
      await sendViaBrevo({ to, subject, text });
      await EmailOutbox.create({ to, subject, text: '(sent via Brevo API)', link: '', kind, delivered: 'smtp' }).catch(() => {});
      return { delivered: 'smtp' };
    } catch (err) {
      console.error('[email] Brevo send failed:', err?.message);
      await EmailOutbox.create({ to, subject, text, link, kind, delivered: 'failed', error: String(err?.message || err).slice(0, 300) }).catch(() => {});
      return { delivered: 'failed' };
    }
  }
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

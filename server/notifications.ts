import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { ADMIN_NOTIFICATION_EMAIL, SITE_NAME } from './config.ts';
import { CONTACT_PHONE } from '../lib/constants.ts';

type NotificationInput = {
  userId?: string | null;
  recipientEmail?: string | null;
  type: string;
  title: string;
  message: string;
  link?: string;
  groupKey?: string;
  emailGroupKey?: string;
  digestDelayMs?: number;
  eventId?: string;
  recipientName?: string | null;
  highlightCode?: string;
  emailMode?: 'immediate' | 'digest' | 'none';
};

const now = () => new Date().toISOString();
let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter(): ReturnType<typeof nodemailer.createTransport> | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    });
  }
  return transporter;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

function getActionLabel(type: string): string {
  if (type === 'scanner_invitation') return 'S’inscrire pour scanner';
  if (type === 'event_created' || type === 'event_submitted' || type.startsWith('event_')) return 'Voir l’événement';
  if (type.startsWith('kyc_')) return 'Accéder à mon dashboard';
  if (type === 'password_reset' || type === 'password_changed') return 'Accéder à la plateforme';
  return 'Accéder au dashboard';
}

async function sendEmail(
  to: string,
  subject: string,
  text: string,
  options: { name?: string | null; type?: string; link?: string; highlightCode?: string } = {},
): Promise<boolean> {
  try {
    const mailer = getTransporter();
    if (!mailer) {
      console.error('Notification email skipped: SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASSWORD are not fully configured.');
      return false;
    }
    const actionUrl = absoluteLink(options.link || '/connexion');
    const safeName = options.name?.trim() ? escapeHtml(options.name.trim()) : '';
    const greeting = safeName ? `Bonjour ${safeName},` : 'Bonjour,';
    const codeBlock = options.highlightCode
      ? `<div style="margin:24px 0;padding:18px 20px;border-radius:12px;background:#f3f0ff;color:#171923;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px">${escapeHtml(options.highlightCode)}</div>`
      : '';
    const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#f5f6fa;font-family:Arial,Helvetica,sans-serif;color:#171923">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f6fa;padding:24px 12px"><tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #e8e9ed;border-radius:16px;overflow:hidden">
      <tr><td style="padding:26px 28px;background:#11131a;color:#fff">
        <img src="${escapeHtml(absoluteLink('/img/loginvoteslab.jpeg'))}" width="44" height="44" alt="VotesLab" style="display:inline-block;width:44px;height:44px;vertical-align:middle;border-radius:50%;margin-right:12px">
        <span style="display:inline-block;vertical-align:middle;font-size:20px;font-weight:800">${escapeHtml(SITE_NAME)}</span>
      </td></tr>
      <tr><td style="padding:30px 28px 32px">
        <p style="margin:0 0 18px;font-size:16px;line-height:1.5">${greeting}</p>
        <div style="font-size:15px;line-height:1.65;color:#404553;white-space:pre-line">${escapeHtml(text)}</div>
        ${codeBlock}
        <p style="margin:26px 0 0"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#7145e8;color:#fff;text-decoration:none;font-size:15px;font-weight:700">${escapeHtml(getActionLabel(options.type || ''))}</a></p>
      </td></tr>
      <tr><td style="padding:18px 28px;border-top:1px solid #eceef2;color:#777d8a;font-size:12px;line-height:1.5">
        Contact : <a href="tel:${escapeHtml(CONTACT_PHONE.replace(/\s+/g, ''))}" style="color:#777d8a">${escapeHtml(CONTACT_PHONE)}</a> ·
        Vous recevez cet e-mail au sujet de votre compte ${escapeHtml(SITE_NAME)}. Si vous n’êtes pas à l’origine de cette action, vous pouvez ignorer ce message.
      </td></tr></table></td></tr></table></body></html>`;
    const textBody = `${greeting}\n\n${text}${options.highlightCode ? `\n\nCode : ${options.highlightCode}` : ''}\n\n${getActionLabel(options.type || '')} : ${actionUrl}\n\nContact : ${CONTACT_PHONE}\n${SITE_NAME}`;
    await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text: textBody,
      html,
    });
    return true;
  } catch (error) {
    console.error(`Notification email failed for ${to}:`, error);
    return false;
  }
}

export async function notify(input: NotificationInput): Promise<void> {
  const createdAt = now();
  if (input.userId) {
    if (input.groupKey) {
      const recent = await db.execute({
        sql: `SELECT id, item_count, message FROM notifications
              WHERE recipient = ? AND channel IN ('dashboard', 'admin') AND group_key = ?
                AND status = 'unread' AND created_at >= ?
              ORDER BY created_at DESC LIMIT 1`,
        args: [input.userId, input.groupKey, new Date(Date.now() - 15 * 60 * 1000).toISOString()],
      });
      if (recent.rows[0]) {
        const count = Number(recent.rows[0].item_count || 1) + 1;
        await db.execute({
          sql: `UPDATE notifications SET message = ?, item_count = ?, payload_json = ?
                WHERE id = ? AND recipient = ?`,
          args: [
            `${input.message} (${count} éléments sur les 15 dernières minutes)`,
            count,
            JSON.stringify({ title: input.title, message: input.message, type: input.type }),
            recent.rows[0].id,
            input.userId,
          ],
        });
      } else {
        await insertDashboardNotification(input, createdAt);
      }
    } else {
      await insertDashboardNotification(input, createdAt);
    }
  }

  if (input.emailMode === 'none') return;
  const contact = input.userId ? await getUserContact(input.userId) : null;
  const email = input.recipientEmail || contact?.email || null;
  if (!email) return;
  if (input.emailMode === 'digest') {
    if (!input.userId || !input.eventId || !(input.emailGroupKey || input.groupKey)) {
      console.error('Cannot queue digest email without userId, eventId, and groupKey.');
      return;
    }
    await queueDigest(input, email, createdAt);
    return;
  }
  await sendEmail(email, input.title, input.message, {
    name: input.recipientName || contact?.name,
    type: input.type,
    link: input.link,
    highlightCode: input.highlightCode,
  });
}

async function insertDashboardNotification(input: NotificationInput, createdAt: string): Promise<void> {
  await db.execute({
    sql: `INSERT INTO notifications
      (id, user_id, type, title, message, link, recipient, channel, template, payload_json, status, created_at, group_key, item_count, window_started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unread', ?, ?, 1, ?)`,
    args: [
      randomUUID(), input.userId!, input.type, input.title, input.message, input.link || '',
      input.userId!, 'dashboard', input.type,
      JSON.stringify({ title: input.title, message: input.message, type: input.type }),
      createdAt, input.groupKey || null, createdAt,
    ],
  });
}

async function getUserContact(userId: string): Promise<{ email: string; name: string } | null> {
  const result = await db.execute({ sql: 'SELECT email, name FROM users WHERE id = ?', args: [userId] });
  return result.rows[0]?.email
    ? { email: String(result.rows[0].email), name: String(result.rows[0].name || '') }
    : null;
}

async function queueDigest(input: NotificationInput, email: string, createdAt: string): Promise<void> {
  const emailGroupKey = input.emailGroupKey || input.groupKey!;
  const result = await db.execute({
    sql: `SELECT id, items_json, item_count FROM notification_email_queue
          WHERE user_id = ? AND event_id = ? AND group_key = ? AND sent_at IS NULL
          ORDER BY created_at DESC LIMIT 1`,
    args: [input.userId!, input.eventId!, emailGroupKey],
  });
  const row = result.rows[0];
  if (row) {
    const items = JSON.parse(String(row.items_json || '[]')) as string[];
    items.push(input.message);
    await db.execute({
      sql: `UPDATE notification_email_queue SET items_json = ?, item_count = ?, updated_at = ? WHERE id = ?`,
      args: [JSON.stringify(items), Number(row.item_count || 0) + 1, createdAt, row.id],
    });
    return;
  }
  await db.execute({
    sql: `INSERT INTO notification_email_queue
      (id, user_id, recipient_email, event_id, group_key, title, items_json, item_count, created_at, updated_at, send_after)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    args: [
      randomUUID(),
      input.userId!,
      email,
      input.eventId!,
      emailGroupKey,
      input.title,
      JSON.stringify([input.message]),
      createdAt,
      createdAt,
      new Date(Date.now() + (input.digestDelayMs ?? 15 * 60 * 1000)).toISOString(),
    ],
  });
}

async function flushDigest(id: string): Promise<void> {
  const result = await db.execute({
    sql: `SELECT id, recipient_email, title, items_json FROM notification_email_queue
          WHERE id = ? AND sent_at IS NULL`,
    args: [id],
  });
  const row = result.rows[0];
  if (!row) return;
  const items = JSON.parse(String(row.items_json || '[]')) as string[];
  const sent = await sendEmail(
    String(row.recipient_email),
    String(row.title),
    `Récapitulatif des dernières activités (${items.length}) :\n\n${items.map((item) => `• ${item}`).join('\n')}`,
    { type: 'activity_digest', link: '/dashboard' },
  );
  if (sent) {
    await db.execute({
      sql: 'UPDATE notification_email_queue SET sent_at = ? WHERE id = ? AND sent_at IS NULL',
      args: [now(), id],
    });
  }
}

let flushing = false;
export function startNotificationDigestWorker(): void {
  const flush = async () => {
    if (flushing) return;
    flushing = true;
    try {
      const due = await db.execute({
        sql: `SELECT id FROM notification_email_queue
              WHERE sent_at IS NULL AND datetime(COALESCE(send_after, datetime(created_at, '+15 minutes'))) <= datetime(?)
              ORDER BY created_at LIMIT 50`,
        args: [now()],
      });
      for (const row of due.rows) await flushDigest(String(row.id));
    } catch (error) {
      console.error('Notification email digest worker failed:', error);
    } finally {
      flushing = false;
    }
  };
  const timer = setInterval(() => void flush(), 60_000);
  timer.unref();
}

export async function notifyAdmins(input: Omit<NotificationInput, 'userId' | 'recipientEmail'>): Promise<void> {
  const admins = await db.execute({
    sql: `SELECT id FROM users WHERE platform_role = 'super_admin' AND status = 'active'`,
  });
  for (const admin of admins.rows) {
    await notify({ ...input, userId: String(admin.id), emailMode: 'none' });
  }
  if (!ADMIN_NOTIFICATION_EMAIL) {
    console.error('ADMIN_NOTIFICATION_EMAIL is not configured; admin email alert was skipped.');
    return;
  }
  await sendEmail(
    ADMIN_NOTIFICATION_EMAIL,
    input.title,
    input.message,
    { name: 'Équipe VotesLab', type: input.type, link: input.link || '/admin' },
  );
}

export async function sendTransactionalEmail(input: {
  to: string;
  name?: string | null;
  subject: string;
  message: string;
  type: string;
  link?: string;
  highlightCode?: string;
}): Promise<boolean> {
  return sendEmail(input.to, input.subject, input.message, input);
}

function absoluteLink(link: string): string {
  if (/^https?:\/\//i.test(link)) return link;
  const origin = process.env.PUBLIC_APP_URL || 'https://voteslab.com';
  return new URL(link.startsWith('/') ? link : `/${link}`, origin).toString();
}

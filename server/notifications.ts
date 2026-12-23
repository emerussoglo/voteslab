import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';
import { db } from './db.ts';
import { ADMIN_NOTIFICATION_EMAIL } from './config.ts';

type NotificationInput = {
  userId?: string | null;
  recipientEmail?: string | null;
  type: string;
  title: string;
  message: string;
  link?: string;
  groupKey?: string;
  eventId?: string;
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

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  try {
    const mailer = getTransporter();
    if (!mailer) {
      console.error('Notification email skipped: SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASSWORD are not fully configured.');
      return false;
    }
    await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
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
  const email = input.recipientEmail || (input.userId ? await getUserEmail(input.userId) : null);
  if (!email) return;
  if (input.emailMode === 'digest') {
    if (!input.userId || !input.eventId || !input.groupKey) {
      console.error('Cannot queue digest email without userId, eventId, and groupKey.');
      return;
    }
    await queueDigest(input, email, createdAt);
    return;
  }
  await sendEmail(email, input.title, `${input.message}${input.link ? `\n\n${absoluteLink(input.link)}` : ''}`);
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

async function getUserEmail(userId: string): Promise<string | null> {
  const result = await db.execute({ sql: 'SELECT email FROM users WHERE id = ?', args: [userId] });
  return result.rows[0]?.email ? String(result.rows[0].email) : null;
}

async function queueDigest(input: NotificationInput, email: string, createdAt: string): Promise<void> {
  const result = await db.execute({
    sql: `SELECT id, items_json, item_count FROM notification_email_queue
          WHERE user_id = ? AND event_id = ? AND group_key = ? AND sent_at IS NULL
          ORDER BY created_at DESC LIMIT 1`,
    args: [input.userId!, input.eventId!, input.groupKey!],
  });
  const row = result.rows[0];
  if (row) {
    const items = JSON.parse(String(row.items_json || '[]')) as string[];
    items.push(input.message);
    await db.execute({
      sql: `UPDATE notification_email_queue SET items_json = ?, item_count = ?, updated_at = ? WHERE id = ?`,
      args: [JSON.stringify(items), Number(row.item_count || 0) + 1, createdAt, row.id],
    });
    if (items.length >= 10) await flushDigest(String(row.id));
    return;
  }
  await db.execute({
    sql: `INSERT INTO notification_email_queue
      (id, user_id, recipient_email, event_id, group_key, title, items_json, item_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    args: [randomUUID(), input.userId!, email, input.eventId!, input.groupKey!, input.title, JSON.stringify([input.message]), createdAt, createdAt],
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
              WHERE sent_at IS NULL AND created_at <= ?
              ORDER BY created_at LIMIT 50`,
        args: [new Date(Date.now() - 15 * 60 * 1000).toISOString()],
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
    `${input.message}${input.link ? `\n\n${absoluteLink(input.link)}` : ''}`,
  );
}

function absoluteLink(link: string): string {
  if (/^https?:\/\//i.test(link)) return link;
  const origin = process.env.PUBLIC_APP_URL || 'https://voteslab.com';
  return new URL(link.startsWith('/') ? link : `/${link}`, origin).toString();
}

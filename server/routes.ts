import 'express-async-errors';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import type { InStatement } from '@libsql/client';
import {
  ADMIN_PASSCODE,
  CONTACT_PHONE,
  DEFAULT_COUNTRIES,
  DONATION_COMMISSION_PERCENT,
  PLATFORM_COMMISSION_BPS,
  SESSION_SECRET,
  SESSION_IDLE_TIMEOUT_MS,
  SITE_NAME,
  TICKET_COMMISSION_PERCENT,
  VOTE_COMMISSION_PERCENT,
  VOTE_MIN_AMOUNT,
} from './config.ts';
import { calculatePayoutAmounts } from './payouts.ts';
import {
  checkRateLimit,
  generateId,
  hashFingerprint,
  hashPassword,
  signSessionToken,
  signTicketCode,
  verifyPassword,
  verifyTicketSignature,
  verifyWebhookSignature,
  type SessionPayload,
} from './crypto.ts';
import { db } from './db.ts';
import { notify, notifyAdmins, sendTransactionalEmail } from './notifications.ts';
import { getActiveSession, refreshActiveSession, revokeSession } from './session.ts';
import { generateTicketCode } from './ticket-codes.ts';
import {
  buildSignedSandboxWebhook,
  getPaymentProvider,
  SandboxPaymentProvider,
  type PaymentProvider,
} from './paymentProvider.ts';
import {
  isSandboxWebhookSimulationAllowed,
  createSasPayCheckoutSession,
  getSasPayMode,
  getConfiguredSasPaySecretKey,
  getSasPayCheckoutStatus,
  parseSasPayAmount,
  parseSasPayCents,
  SasPayApiError,
  transactionAmountsFromVerification,
  transactionAmountsFromWebhook,
  verifySasPayPayment,
  verifySasPayWebhookSignature,
  type SasPayTransactionAmounts,
} from '../lib/payment/saspay.ts';
import {
  getPublicR2Object,
  getPublicR2Url,
  getPrivateR2ObjectMetadata,
  privateR2ObjectExists,
  signPrivateR2Object,
  uploadR2Object,
} from '../lib/r2.ts';

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

const configuredCollaboratorLimit = Number(process.env.MAX_EVENT_COLLABORATORS || 10);
const MAX_EVENT_COLLABORATORS = Number.isFinite(configuredCollaboratorLimit)
  ? Math.max(4, Math.floor(configuredCollaboratorLimit))
  : 10;

type EventAccessRole = 'owner' | 'gestionnaire' | 'scanner' | null;

async function getEventAccessRole(eventId: string, session: SessionPayload | undefined): Promise<EventAccessRole> {
  if (!session) return null;
  if (session.role === 'super_admin') return 'owner';
  const event = await db.execute({ sql: 'SELECT organization_id FROM events WHERE id = ?', args: [eventId] });
  if (!event.rows[0]) return null;
  if (session.orgId && String(event.rows[0].organization_id) === session.orgId) return 'owner';
  const collaborator = await db.execute({
    sql: `SELECT role FROM event_collaborators WHERE event_id = ? AND user_id = ? AND status = 'active'`,
    args: [eventId, session.userId],
  });
  const role = String(collaborator.rows[0]?.role || '');
  return role === 'gestionnaire' || role === 'scanner' ? role : null;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return 'Masqué';
  return `${'•'.repeat(Math.max(4, digits.length - 2))}${digits.slice(-2)}`;
}

function maskBuyerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || 'Participant';
  const lastName = parts[parts.length - 1];
  return `${parts[0]} ${lastName[0]?.toUpperCase() || ''}.`;
}

async function createTicketWithUniqueCode(input: {
  orderId: string;
  eventId: string;
  eventTitle: string;
  ticketTypeId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  createdAt: string;
}): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateTicketCode(input.eventTitle);
    const existing = await db.execute({ sql: 'SELECT id FROM tickets WHERE code = ?', args: [code] });
    if (existing.rows[0]) continue;
    try {
      await db.execute({
        sql: `INSERT INTO tickets (id, order_id, event_id, ticket_type_id, code, signature, buyer_name, buyer_phone, buyer_email, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid', ?)`,
        args: [
          generateId('tkt'),
          input.orderId,
          input.eventId,
          input.ticketTypeId,
          code,
          signTicketCode(code, input.eventId),
          input.buyerName,
          input.buyerPhone,
          input.buyerEmail,
          input.createdAt,
        ],
      });
      return;
    } catch (error) {
      if (String(error).includes('UNIQUE constraint failed: tickets.code')) continue;
      throw error;
    }
  }
  throw new Error('Unable to generate a unique ticket code after 10 attempts.');
}

function hashResetIdentifier(value: string): string {
  return createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}

function hashResetCode(requestId: string, code: string): string {
  return createHmac('sha256', SESSION_SECRET).update(`${requestId}:${code}`).digest('hex');
}

function matchesResetCode(expectedHash: string, requestId: string, code: string): boolean {
  const expected = Buffer.from(expectedHash, 'hex');
  const supplied = Buffer.from(hashResetCode(requestId, code), 'hex');
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
      ?.split(',')[0]
      ?.trim()
      .toLowerCase() === 'https';
  const parts = [
    `vl_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.ceil(SESSION_IDLE_TIMEOUT_MS / 1000)}`,
    'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function issueSession(
  req: Request,
  res: Response,
  payload: Omit<SessionPayload, 'sessionId' | 'exp'>,
): Promise<void> {
  const sessionId = randomUUID();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_IDLE_TIMEOUT_MS).toISOString();
  await db.execute({
    sql: 'INSERT INTO auth_sessions (id, user_id, expires_at, last_activity_at, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [sessionId, payload.userId, expiresAt, now, now],
  });
  setSessionCookie(req, res, signSessionToken({ ...payload, sessionId }));
}

async function readActiveSession(cookieHeader: string | undefined): Promise<SessionPayload | null> {
  return getActiveSession(parseCookies(cookieHeader).vl_session);
}

function clearSessionCookie(req: Request, res: Response): void {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
      ?.split(',')[0]
      ?.trim()
      .toLowerCase() === 'https';
  const parts = ['vl_session=', 'Path=/', 'HttpOnly', 'Max-Age=0', 'SameSite=Lax'];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyCsrf(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'VotesLab') return true;
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = (
    (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ||
    req.headers.host ||
    ''
  ).split(',')[0].trim().toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const tokenValue = parseCookies(req.headers.cookie).vl_session;
  void refreshActiveSession(tokenValue).then(({ session, refreshedToken }) => {
  if (!session) {
    clearSessionCookie(req, res);
    res.status(401).json({
      error: 'Votre session a expiré, reconnectez-vous.',
      code: 'SESSION_EXPIRED',
    });
    return;
  }
  if (!verifyCsrf(req)) {
    res.status(403).json({ error: 'Vérification de sécurité CSRF échouée.' });
    return;
  }
  if (refreshedToken) setSessionCookie(req, res, refreshedToken);
  req.session = session;
  next();
  }).catch(next);
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.session?.role !== 'super_admin') {
      res.status(403).json({ error: 'Accès réservé au super administrateur.' });
      return;
    }
    void db
      .execute({
        sql: `SELECT id FROM users WHERE id = ? AND platform_role = 'super_admin' AND status = 'active'`,
        args: [req.session.userId],
      })
      .then((result) => {
        if (!result.rows[0]) {
          res.status(403).json({ error: 'Compte administrateur inactif ou non autorisé.' });
          return;
        }
        next();
      })
      .catch(next);
  });
}

function sanitizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').slice(0, 20);
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function slugifyOrganizationName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'organisation';
}

async function createOrganizationSlug(name: string): Promise<string> {
  const base = slugifyOrganizationName(name);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${generateId().slice(0, 8).toLowerCase()}`;
    const existing = await db.execute({ sql: 'SELECT 1 FROM organizations WHERE slug = ?', args: [slug] });
    if (existing.rows.length === 0) return slug;
  }
  throw new Error('Impossible de générer un slug d’organisation unique après plusieurs tentatives.');
}

function isPublicR2ImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const publicBase = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
  return Boolean(publicBase && value.startsWith(`${publicBase}/`));
}

function sanitizeImageUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('svg:')) return trimmed.slice(0, 500);
  if (isPublicR2ImageUrl(trimmed)) return trimmed.slice(0, 1000);
  return '';
}

function getUploadType(contentType: string): { extension: string; isValid: (body: Buffer) => boolean } | null {
  const imageTypes: Record<string, { extension: string; isValid: (body: Buffer) => boolean }> = {
    'image/jpeg': {
      extension: 'jpg',
      isValid: (body) => body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff,
    },
    'image/png': {
      extension: 'png',
      isValid: (body) => body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    },
    'image/webp': {
      extension: 'webp',
      isValid: (body) => body.length >= 12 && body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP',
    },
    'application/pdf': {
      extension: 'pdf',
      isValid: (body) => body.length >= 5 && body.toString('ascii', 0, 5) === '%PDF-',
    },
  };
  return imageTypes[contentType] || null;
}

function isOwnedKycObjectKey(key: string, userId: string): boolean {
  const safeUserId = userId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^kyc/${safeUserId}/[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`, 'i').test(key);
}

async function organizationHasApprovedKyc(orgId: string): Promise<boolean> {
  const result = await db.execute({
    sql: `SELECT kyc_status FROM organizations WHERE id = ?`,
    args: [orgId],
  });
  return result.rows[0]?.kyc_status === 'verified';
}

async function eventEditBlockReason(eventId: string, lockAfterPaidVotes = false): Promise<string | null> {
  const result = await db.execute({
    sql: `SELECT e.status,
                 (SELECT COUNT(*) FROM votes v
                  WHERE v.event_id = e.id AND v.source = 'paid' AND v.cancelled = 0) AS paid_votes
          FROM events e WHERE e.id = ?`,
    args: [eventId],
  });
  const event = result.rows[0];
  if (!event) return 'Événement introuvable.';
  if (event.status === 'pending') return 'Cet événement est en attente de validation et ne peut plus être modifié.';
  if (lockAfterPaidVotes && Number(event.paid_votes) > 0) {
    return 'Les candidats ne peuvent plus être modifiés après le premier vote payé.';
  }
  return null;
}

async function logAudit(actor: string, action: string, target: string, details: Record<string, unknown> = {}) {
  await db.execute({
    sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [generateId('aud'), actor, action, target, JSON.stringify(details), new Date().toISOString()],
  });
}

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const res = await db.execute({ sql: `SELECT value_json FROM platform_settings WHERE key = ?`, args: [key] });
  const raw = res.rows[0]?.value_json as string | undefined;
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Idempotent payment confirmation: ONLY place where paid votes or tickets are credited!
 */
async function processConfirmedPayment(
  orderId: string,
  eventType: 'payment.succeeded' | 'payment.failed',
  payment?: {
    transactionId: string;
    reference: string;
    amounts?: SasPayTransactionAmounts;
    status?: 'failed' | 'cancelled' | 'expired';
  },
) {
  const orderRes = await db.execute({ sql: `SELECT * FROM orders WHERE id = ?`, args: [orderId] });
  const order = orderRes.rows[0];
  if (!order) return { ok: false, reason: 'order_not_found' };

  // Strict idempotency guard
  if (order.status === 'paid') {
    return { ok: true, idempotent: true, status: 'paid' };
  }
  if (order.payment_provider === 'saspay' && eventType === 'payment.succeeded') {
    const amounts = payment?.amounts;
    if (!payment?.transactionId || !payment.reference || !amounts) {
      throw new Error('Les montants vérifiés SasPay sont requis pour confirmer une commande.');
    }
    const amountCents = parseSasPayCents(amounts.amount);
    const feeCents = parseSasPayCents(amounts.fee);
    const chargedCents = parseSasPayCents(amounts.charged);
    const netCents = parseSasPayCents(amounts.netAmount);
    const requestedCents = BigInt(Number(order.amount)) * 100n;
    const expectedCharged =
      amounts.feeChargeMode === 'ADD_ON' ? amountCents + feeCents : amountCents;
    const expectedNet =
      amounts.feeChargeMode === 'ADD_ON' ? amountCents : amountCents - feeCents;
    if (
      amountCents !== requestedCents ||
      amounts.currency !== String(order.currency) ||
      chargedCents !== expectedCharged ||
      netCents !== expectedNet ||
      expectedNet < 0n
    ) {
      throw new Error('Les montants de la transaction SasPay ne correspondent pas à la commande.');
    }
  }

  const nowIso = new Date().toISOString();

  if (eventType === 'payment.failed') {
    const failedStatus = payment?.status || 'failed';
    await db.execute({
      sql: `UPDATE orders
            SET status = 'failed', saspay_transaction_id = COALESCE(?, saspay_transaction_id),
                saspay_reference = COALESCE(?, saspay_reference),
                saspay_status = ?
            WHERE id = ? AND status = 'pending'`,
      args: [
        payment?.transactionId ?? null,
        payment?.reference ?? null,
        failedStatus === 'cancelled' ? 'CANCELLED' : failedStatus === 'expired' ? 'EXPIRED' : 'FAILED',
        orderId,
      ],
    });
    return { ok: true, status: 'failed' };
  }

  const eventRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [order.event_id] });
  const event = eventRes.rows[0];
  if (!event) return { ok: false, reason: 'event_not_found' };
  const now = Date.now();
  const meta = JSON.parse((order.metadata_json as string) || '{}');
  if (
    order.type === 'vote' &&
    (!['live', 'upcoming'].includes(String(event.status)) ||
      now < new Date(String(event.starts_at)).getTime() ||
      now >= new Date(String(event.ends_at)).getTime() ||
      !Number.isInteger(Number(meta.quantity)) ||
      Number(meta.quantity) < 1 ||
      !meta.candidateId)
  ) {
    await db.execute({
      sql: `UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'`,
      args: [orderId],
    });
    return { ok: false, status: 'failed', reason: 'voting_closed' };
  }
  if (order.type === 'vote') {
    const candidateRes = await db.execute({
      sql: `SELECT id FROM candidates WHERE id = ? AND event_id = ? AND active = 1`,
      args: [meta.candidateId, order.event_id],
    });
    if (!candidateRes.rows[0]) {
      await db.execute({ sql: `UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'`, args: [orderId] });
      return { ok: false, status: 'failed', reason: 'candidate_unavailable' };
    }
  }
  if (order.type === 'ticket') {
    const items = Array.isArray(meta.items) ? meta.items as { ticketTypeId: string; quantity: number }[] : [];
    let ticketsUnavailable =
      items.length === 0 ||
      !['live', 'upcoming'].includes(String(event.status)) ||
      now >= new Date(String(event.ends_at)).getTime();
    for (const item of items) {
      const typeRes = await db.execute({
        sql: `SELECT stock, sold_count, sales_start, sales_end FROM ticket_types WHERE id = ? AND event_id = ?`,
        args: [item.ticketTypeId, order.event_id],
      });
      const ticketType = typeRes.rows[0];
      const quantity = Number(item.quantity);
      if (
        !ticketType ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > Number(ticketType.stock) - Number(ticketType.sold_count) ||
        (ticketType.sales_start && now < new Date(String(ticketType.sales_start)).getTime()) ||
        (ticketType.sales_end && now >= new Date(String(ticketType.sales_end)).getTime())
      ) {
        ticketsUnavailable = true;
        break;
      }
    }
    if (ticketsUnavailable) {
      await db.execute({ sql: `UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'`, args: [orderId] });
      return { ok: false, status: 'failed', reason: 'tickets_unavailable' };
    }
  }
  if (order.type === 'donation') {
    const campaignRes = await db.execute({
      sql: `SELECT suggested_amounts_json, allow_custom_amount
            FROM donation_campaigns WHERE event_id = ?`,
      args: [order.event_id],
    });
    const campaign = campaignRes.rows[0];
    let suggestedAmounts: number[] = [];
    try {
      suggestedAmounts = JSON.parse(String(campaign?.suggested_amounts_json || '[]')) as number[];
    } catch (error) {
      console.error('Invalid suggested donation amounts:', order.event_id, error);
    }
    const amountIsValid = Number(order.amount) > 0 && Number.isSafeInteger(Number(order.amount));
    const amountIsAllowed =
      Boolean(campaign?.allow_custom_amount) ||
      suggestedAmounts.includes(Number(order.amount));
    if (!campaign || !['live', 'upcoming'].includes(String(event.status)) || !amountIsValid || !amountIsAllowed) {
      await db.execute({ sql: `UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'`, args: [orderId] });
      return { ok: false, status: 'failed', reason: 'donation_campaign_unavailable' };
    }
  }

  // Atomically transition pending/failed -> paid so concurrent webhooks cannot double-credit
  const updateRes = await db.execute({
    sql: `UPDATE orders
          SET status = 'paid', paid_at = ?, saspay_transaction_id = COALESCE(?, saspay_transaction_id),
              saspay_reference = COALESCE(?, saspay_reference), saspay_status = 'SUCCESS'
          WHERE id = ? AND status IN ('pending', 'failed')`,
    args: [nowIso, payment?.transactionId ?? null, payment?.reference ?? null, orderId],
  });
  if (updateRes.rowsAffected === 0) {
    return { ok: true, idempotent: true, status: 'paid' };
  }

  const gross = Number(order.amount);
  const recordedAmount = payment?.amounts;
  const paymentFee = recordedAmount ? parseSasPayAmount(recordedAmount.fee) : Math.round(gross * 0.025);
  const charged = recordedAmount?.charged || `${gross}.00`;
  const providerNet = recordedAmount ? parseSasPayAmount(recordedAmount.netAmount) : gross;
  const platformCommission = 0;
  const organizerNet = Math.max(0, providerNet);

  await db.execute({
    sql: `INSERT OR IGNORE INTO transactions_ledger
            (id, order_id, organization_id, gross_amount, payment_fee, platform_commission,
             commission_calculated, organizer_net, payment_provider, saspay_amount, saspay_fee,
             saspay_charged, saspay_net_amount, saspay_fee_charge_mode, currency, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      generateId('ldg'),
      orderId,
      event.organization_id,
      gross,
      paymentFee,
      platformCommission,
      organizerNet,
      String(order.payment_provider || 'sandbox'),
      recordedAmount?.amount ?? null,
      recordedAmount?.fee ?? null,
      recordedAmount?.charged ?? null,
      recordedAmount?.netAmount ?? null,
      recordedAmount?.feeChargeMode ?? null,
      order.currency,
      nowIso,
    ],
  });

  if (order.type === 'vote') {
    const candidateId = String(meta.candidateId || '');
    const quantity = Math.max(1, Number(meta.quantity || 1));
    await db.execute({
      sql: `INSERT INTO votes (id, order_id, event_id, candidate_id, quantity, source, anonymized_fingerprint, phone_hash, country, flagged, cancelled, created_at)
            VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, 0, ?)`,
      args: [
        generateId('vote'),
        orderId,
        order.event_id,
        candidateId,
        quantity,
        hashFingerprint(String(meta.fingerprint || order.phone)),
        hashFingerprint(String(order.phone)),
        String(event.country || 'BJ'),
        quantity >= 100 ? 1 : 0,
        nowIso,
      ],
    });
    await db.execute({
      sql: `INSERT INTO notifications (id, recipient, channel, template, payload_json, status, created_at) VALUES (?, ?, 'sms', 'vote_receipt', ?, 'sent', ?)`,
      args: [generateId('ntf'), order.phone, JSON.stringify({ orderId, quantity, event: event.title }), nowIso],
    });
    const [ownerResult, candidateNameResult] = await Promise.all([
      db.execute({
        sql: `SELECT u.id FROM organization_members om JOIN users u ON u.id = om.user_id
              WHERE om.organization_id = ? AND om.role = 'owner' LIMIT 1`,
        args: [event.organization_id],
      }),
      db.execute({ sql: 'SELECT name FROM candidates WHERE id = ?', args: [candidateId] }),
    ]);
    const ownerId = ownerResult.rows[0]?.id ? String(ownerResult.rows[0].id) : null;
    if (ownerId) {
      const voteWindow = await db.execute({
        sql: `SELECT COALESCE(SUM(quantity), 0) AS count FROM votes
              WHERE event_id = ? AND cancelled = 0 AND created_at >= ?`,
        args: [String(event.id), new Date(Date.now() - 10 * 60 * 1000).toISOString()],
      });
      const useDigest = Number(voteWindow.rows[0]?.count || 0) > 5;
      const message = `${maskPhone(String(order.phone || ''))} a voté pour ${String(candidateNameResult.rows[0]?.name || 'un candidat')} (${quantity} vote${quantity > 1 ? 's' : ''}).`;
      await notify({
        userId: ownerId,
        type: 'vote_received',
        title: `Vote reçu — ${String(event.title)}`,
        message,
        link: `/dashboard/evenements/${String(event.id)}`,
        eventId: String(event.id),
        groupKey: `vote:${String(event.id)}:${candidateId}`,
        emailGroupKey: `vote:${String(event.id)}`,
        digestDelayMs: 10 * 60 * 1000,
        emailMode: useDigest ? 'digest' : 'immediate',
      }).catch((error: unknown) => console.error('Could not notify organizer about a vote:', error));
    }
  } else if (order.type === 'ticket') {
    const items = (meta.items || []) as { ticketTypeId: string; quantity: number }[];
    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity));
      const [ownerResult, typeNameResult] = await Promise.all([
        db.execute({
          sql: `SELECT u.id FROM organization_members om JOIN users u ON u.id = om.user_id
                WHERE om.organization_id = ? AND om.role = 'owner' LIMIT 1`,
          args: [event.organization_id],
        }),
        db.execute({ sql: 'SELECT name FROM ticket_types WHERE id = ?', args: [item.ticketTypeId] }),
      ]);
      const ownerId = ownerResult.rows[0]?.id ? String(ownerResult.rows[0].id) : null;
      if (ownerId) {
        await notify({
          userId: ownerId,
          type: 'ticket_purchased',
          title: `Billets vendus — ${String(event.title)}`,
          message: `${String(order.buyer_name || 'Un acheteur')} a acheté ${String(typeNameResult.rows[0]?.name || 'un billet')} x${qty}.`,
          link: `/dashboard/evenements/${String(event.id)}`,
          eventId: String(event.id),
          groupKey: `ticket:${String(event.id)}:${String(item.ticketTypeId)}`,
          emailMode: 'immediate',
        }).catch((error: unknown) => console.error('Could not notify organizer about a ticket order:', error));
      }
      await db.execute({
        sql: `UPDATE ticket_types SET sold_count = sold_count + ? WHERE id = ?`,
        args: [qty, item.ticketTypeId],
      });
      for (let i = 0; i < qty; i++) {
        await createTicketWithUniqueCode({
          orderId,
          eventId: String(order.event_id),
          eventTitle: String(event.title),
          ticketTypeId: item.ticketTypeId,
          buyerName: String(order.buyer_name || 'Invité VotesLab'),
          buyerPhone: String(order.phone),
          buyerEmail: String(order.email || ''),
          createdAt: nowIso,
        });
      }
    }
    if (order.promo_code) {
      await db.execute({
        sql: `UPDATE promo_codes SET used_count = used_count + 1 WHERE event_id = ? AND UPPER(code) = UPPER(?)`,
        args: [order.event_id, order.promo_code],
      });
    }
    await db.execute({
      sql: `INSERT INTO notifications (id, recipient, channel, template, payload_json, status, created_at) VALUES (?, ?, 'whatsapp', 'ticket_issued', ?, 'sent', ?)`,
      args: [generateId('ntf'), order.phone, JSON.stringify({ orderId, event: event.title }), nowIso],
    });
  } else if (order.type === 'donation') {
    const anonymous = Boolean(meta.anonymous);
    const donorName = String(meta.donorName || order.buyer_name || 'Donateur');
    const notificationDonorName = anonymous ? 'Anonyme' : donorName;
    await db.execute({
      sql: `INSERT OR IGNORE INTO donations
              (id, order_id, event_id, donor_name, donor_phone, donor_email, anonymous, amount, currency, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        generateId('don'),
        orderId,
        String(order.event_id),
        donorName,
        String(order.phone),
        String(order.email || ''),
        anonymous ? 1 : 0,
        gross,
        String(order.currency),
        nowIso,
      ],
    });
    const owner = await db.execute({
      sql: `SELECT u.id FROM organization_members om JOIN users u ON u.id = om.user_id
            WHERE om.organization_id = ? AND om.role = 'owner' LIMIT 1`,
      args: [event.organization_id],
    });
    if (owner.rows[0]?.id) {
      await notify({
        userId: String(owner.rows[0].id),
        type: 'donation_received',
        title: `Don reçu — ${String(event.title)}`,
        message: `${notificationDonorName} a contribué ${gross.toLocaleString('fr-FR')} ${String(order.currency)}.`,
        link: `/dashboard/dons`,
        eventId: String(event.id),
        groupKey: `donation:${String(event.id)}`,
        emailMode: 'immediate',
      }).catch((error: unknown) => console.error('Could not notify organizer about a donation:', error));
    }
  }

  if (order.email) {
    const voteQuantity = Math.max(1, Number(meta.quantity || 1));
    const confirmationMessage =
      order.type === 'ticket'
        ? `Votre paiement pour ${String(event.title)} est confirmé. Vos billets et leurs QR codes sont disponibles sur votre page de confirmation.`
        : order.type === 'donation'
          ? `Merci pour votre don de ${gross.toLocaleString('fr-FR')} ${String(order.currency)} à ${String(event.title)}.`
          : `Votre paiement pour ${voteQuantity} vote${voteQuantity > 1 ? 's' : ''} à ${String(event.title)} est confirmé.`;
    await sendTransactionalEmail({
      to: String(order.email),
      name: String(order.buyer_name || ''),
      subject: order.type === 'ticket' ? 'Vos billets VotesLab sont confirmés' : 'Paiement confirmé — VotesLab',
      message: confirmationMessage,
      type: 'payment_confirmation',
      link: `/paiement/retour?commande=${encodeURIComponent(orderId)}`,
    }).catch((error: unknown) => console.error('Could not send the payment confirmation email:', error));
  }

  return { ok: true, status: 'paid' };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clientPaymentProvider(provider: string): string {
  return provider === 'sandbox' && !isSandboxWebhookSimulationAllowed() ? 'saspay' : provider;
}

const supportedSasPayEvents = new Set([
  'transaction.created',
  'transaction.success',
  'transaction.failed',
  'transaction.cancelled',
  'settlement.requested',
  'settlement.approved',
  'settlement.success',
  'settlement.failed',
  'settlement.cancelled',
  'wallet_transfer.requested',
  'wallet_transfer.completed',
  'wallet_transfer.rejected',
  'webhook.test',
]);

async function markSasPayWebhookProcessed(transactionId: string, event: string): Promise<void> {
  await db.execute({
    sql: `UPDATE saspay_webhook_events SET processed_at = ?
          WHERE transaction_id = ? AND event = ? AND processed_at IS NULL`,
    args: [new Date().toISOString(), transactionId, event],
  });
}

async function processSasPayWebhookEvent(orderId: string, webhook: {
  transaction_id: string;
  reference: string;
  event: string;
  amount: string | null;
  fee: string | null;
  charged: string | null;
  net_amount: string | null;
  fee_charge_mode: string | null;
  currency: string | null;
}) {
  if (webhook.event !== 'transaction.success' && webhook.event !== 'transaction.failed') {
    return { ok: true, ignored: true };
  }
  let amounts: SasPayTransactionAmounts | undefined;
  if (webhook.event === 'transaction.success') {
    if (
      webhook.amount === null ||
      webhook.fee === null ||
      webhook.charged === null ||
      webhook.net_amount === null ||
      webhook.fee_charge_mode === null ||
      webhook.currency === null
    ) {
      throw new Error('Événement SasPay incomplet.');
    }
    amounts = transactionAmountsFromWebhook({
      amount: webhook.amount,
      fee: webhook.fee,
      charged: webhook.charged,
      net_amount: webhook.net_amount,
      fee_charge_mode: webhook.fee_charge_mode,
      currency: webhook.currency,
    });
  }
  const result = await processConfirmedPayment(
    orderId,
    webhook.event === 'transaction.success' ? 'payment.succeeded' : 'payment.failed',
    {
      transactionId: webhook.transaction_id,
      reference: webhook.reference,
      amounts,
    },
  );
  await markSasPayWebhookProcessed(webhook.transaction_id, webhook.event);
  return result;
}

async function reconcileSasPayOrder(order: Record<string, unknown>): Promise<void> {
  const orderId = String(order.id);
  const sessionId = String(order.saspay_checkout_session_id || '');
  if (!sessionId || order.status !== 'pending') return;

  const session = await getSasPayCheckoutStatus(sessionId);
  const transactionId = session.transaction_id || '';
  const reference = session.transaction_reference || '';
  if (transactionId) {
    await db.execute({
      sql: `UPDATE orders SET saspay_transaction_id = ?, saspay_reference = ?, saspay_status = ?
            WHERE id = ? AND status = 'pending'`,
      args: [transactionId, reference || null, session.status, orderId],
    });

    const webhookResult = await db.execute({
      sql: `SELECT * FROM saspay_webhook_events
            WHERE transaction_id = ? AND event IN ('transaction.success', 'transaction.failed')
              AND processed_at IS NULL
            ORDER BY received_at DESC LIMIT 1`,
      args: [transactionId],
    });
    const webhook = webhookResult.rows[0];
    if (webhook) {
      await processSasPayWebhookEvent(orderId, {
        transaction_id: String(webhook.transaction_id),
        reference: String(webhook.reference),
        event: String(webhook.event),
        amount: typeof webhook.amount === 'string' ? webhook.amount : null,
        fee: typeof webhook.fee === 'string' ? webhook.fee : null,
        charged: typeof webhook.charged === 'string' ? webhook.charged : null,
        net_amount: typeof webhook.net_amount === 'string' ? webhook.net_amount : null,
        fee_charge_mode: typeof webhook.fee_charge_mode === 'string' ? webhook.fee_charge_mode : null,
        currency: typeof webhook.currency === 'string' ? webhook.currency : null,
      });
      return;
    }

    const transactionStatus = String(session.transaction_status || '');
    if (transactionStatus === 'CANCELLED') {
      await processConfirmedPayment(orderId, 'payment.failed', {
        transactionId,
        reference,
        status: 'cancelled',
      });
      return;
    }
    if (transactionStatus === 'FAILED') {
      await processConfirmedPayment(orderId, 'payment.failed', {
        transactionId,
        reference,
        status: 'failed',
      });
      return;
    }
    if (session.status === 'PAID' || transactionStatus === 'SUCCESS') {
      const payment = await verifySasPayPayment(transactionId);
      if (payment.status === 'SUCCESS') {
        const amounts = transactionAmountsFromVerification(payment);
        await processConfirmedPayment(orderId, 'payment.succeeded', {
          transactionId,
          reference: payment.reference || reference,
          amounts,
        });
        await db.execute({
          sql: `UPDATE saspay_webhook_events SET processed_at = ?
                WHERE transaction_id = ? AND processed_at IS NULL`,
          args: [new Date().toISOString(), transactionId],
        });
        return;
      }
      if (payment.status === 'FAILED' || payment.status === 'CANCELLED') {
        await processConfirmedPayment(orderId, 'payment.failed', {
          transactionId,
          reference: payment.reference || reference,
          status: payment.status === 'CANCELLED' ? 'cancelled' : 'failed',
        });
        await db.execute({
          sql: `UPDATE saspay_webhook_events SET processed_at = ?
                WHERE transaction_id = ? AND processed_at IS NULL`,
          args: [new Date().toISOString(), transactionId],
        });
        return;
      }
      return;
    }
  }

  if (session.status === 'EXPIRED' || session.status === 'CANCELLED') {
    await db.execute({
      sql: `UPDATE orders SET status = 'failed', saspay_status = ?
            WHERE id = ? AND status = 'pending'`,
      args: [session.status, orderId],
    });
  }
}

const SASPAY_RECONCILIATION_AGE_MS = 5 * 60 * 1000;
const SASPAY_RECONCILIATION_COOLDOWN_MS = 5 * 60 * 1000;
const SASPAY_RECONCILIATION_BATCH_SIZE = 25;

async function reconcilePendingSasPayOrders(orderId?: string): Promise<{
  checked: number;
  reconciled: number;
  failedErrors: Map<string, unknown>;
}> {
  if (!process.env.SASPAY_SECRET_KEY?.trim()) {
    return { checked: 0, reconciled: 0, failedErrors: new Map() };
  }

  const now = new Date();
  const checkedAt = now.toISOString();
  const createdBefore = new Date(now.getTime() - SASPAY_RECONCILIATION_AGE_MS).toISOString();
  const checkedBefore = new Date(now.getTime() - SASPAY_RECONCILIATION_COOLDOWN_MS).toISOString();
  const orderFilter = orderId ? 'AND id = ?' : '';
  const pendingOrders = await db.execute({
    sql: `SELECT * FROM orders
          WHERE payment_provider = 'saspay' AND status = 'pending'
            AND saspay_checkout_session_id IS NOT NULL AND created_at <= ?
            AND (saspay_last_checked_at IS NULL OR saspay_last_checked_at <= ?)
            ${orderFilter}
          ORDER BY created_at ASC LIMIT ${SASPAY_RECONCILIATION_BATCH_SIZE}`,
    args: orderId ? [createdBefore, checkedBefore, orderId] : [createdBefore, checkedBefore],
  });

  let checked = 0;
  let reconciled = 0;
  const failedErrors = new Map<string, unknown>();
  for (const order of pendingOrders.rows) {
    const claim = await db.execute({
      sql: `UPDATE orders SET saspay_last_checked_at = ?
            WHERE id = ? AND payment_provider = 'saspay' AND status = 'pending'
              AND created_at <= ?
              AND (saspay_last_checked_at IS NULL OR saspay_last_checked_at <= ?)`,
      args: [checkedAt, order.id, createdBefore, checkedBefore],
    });
    if (claim.rowsAffected !== 1) continue;

    checked += 1;
    try {
      await reconcileSasPayOrder(order);
      const refreshed = await db.execute({
        sql: 'SELECT status FROM orders WHERE id = ?',
        args: [order.id],
      });
      if (refreshed.rows[0]?.status !== 'pending') reconciled += 1;
    } catch (error) {
      failedErrors.set(String(order.id), error);
      console.error('SasPay payment reconciliation failed:', {
        orderId: order.id,
        status: error instanceof SasPayApiError ? error.status : undefined,
      });
    }
  }

  return { checked, reconciled, failedErrors };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.post('/chat', async (req, res) => {
    const message = sanitizeText(req.body?.message, 1200);
    if (!message) {
      res.status(400).json({ error: 'Saisissez un message pour continuer.' });
      return;
    }
    res.json({
      reply: 'Merci pour votre message. L’assistant VotesLab n’est pas encore connecté. Consultez la FAQ ou contactez notre équipe depuis la page Contact.',
    });
  });

  router.post(
    '/upload',
    requireAuth,
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }),
    async (req: AuthedRequest, res) => {
      if (!req.session?.orgId) {
        res.status(403).json({ error: 'Un compte organisateur est requis pour envoyer une image.' });
        return;
      }
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const uploadType = getUploadType(contentType);
      const body = req.body;
      if (!uploadType || !Buffer.isBuffer(body) || body.length === 0 || !uploadType.isValid(body)) {
        res.status(400).json({ error: 'Image invalide. Formats autorisés : JPEG, PNG et WebP.' });
        return;
      }
      if (body.length > 4 * 1024 * 1024) {
        res.status(413).json({ error: 'L’image dépasse la taille maximale de 4 Mo.' });
        return;
      }

      const key = `images/${req.session.orgId}/${randomUUID()}.${uploadType.extension}`;
      try {
        await uploadR2Object(key, body, contentType);
        res.status(201).json({ key, url: getPublicR2Url(key) });
      } catch (error) {
        console.error('Public R2 image upload failed:', error);
        res.status(502).json({ error: 'Impossible d’envoyer l’image vers le stockage. Réessayez.' });
      }
    },
  );

  router.post(
    '/upload/kyc',
    requireAuth,
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      limit: '5mb',
    }),
    async (req: AuthedRequest, res) => {
      if (!req.session?.orgId) {
        res.status(403).json({ error: 'Un compte organisateur est requis pour envoyer un document KYC.' });
        return;
      }
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const uploadType = getUploadType(contentType);
      const body = req.body;
      if (!uploadType || !Buffer.isBuffer(body) || body.length === 0 || !uploadType.isValid(body)) {
        res.status(400).json({ error: 'Fichier invalide. Formats autorisés : JPEG, PNG, WebP et PDF.' });
        return;
      }
      if (body.length > 5 * 1024 * 1024) {
        res.status(413).json({ error: 'Le document dépasse la taille maximale de 5 Mo.' });
        return;
      }

      const key = `kyc/${req.session.userId}/${randomUUID()}.${uploadType.extension}`;
      try {
        await uploadR2Object(key, body, contentType, true);
        res.status(201).json({ key });
      } catch (error) {
        console.error('Private R2 KYC upload failed:', error);
        res.status(502).json({ error: 'Impossible de stocker le document de vérification. Réessayez.' });
      }
    },
  );

  router.get('/health', async (_req, res) => {
    await db.execute('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  });

  // ================= PUBLIC CONFIG & HOME =================
  router.get('/config', async (_req, res) => {
    const siteName = SITE_NAME;
    const countries = await getSetting('countries', DEFAULT_COUNTRIES);
    const legal = await getSetting('legal_texts', {
      company: siteName,
      email: 'contactvoteslab@gmail.com',
      phone: CONTACT_PHONE,
      address: 'Cotonou, Bénin',
    });
    // NEVER expose plans or commissions here
    res.json({
      siteName,
      countries: countries.filter((c) => c.active),
      legal: { ...legal, email: 'contactvoteslab@gmail.com', phone: CONTACT_PHONE },
      voteMinAmount: VOTE_MIN_AMOUNT,
    });
  });

  async function enrichPublicEvents(rows: Record<string, unknown>[]) {
    if (rows.length === 0) return [];
    const eventIds = rows.map((r) => String(r.id));
    const placeholders = eventIds.map(() => '?').join(', ');
    const candRes = await db.execute({
      sql: `SELECT c.id, c.event_id, c.name, c.photo, c.number,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum
            FROM candidates c
            WHERE c.event_id IN (${placeholders}) AND c.active = 1
            ORDER BY votes_sum DESC, c.number ASC`,
      args: eventIds,
    });

    const candsByEvent = new Map<string, typeof candRes.rows>();
    for (const row of candRes.rows) {
      const eid = String(row.event_id);
      const list = candsByEvent.get(eid) || [];
      list.push(row);
      candsByEvent.set(eid, list);
    }

    return rows.map((r) => {
      const eid = String(r.id);
      const cands = candsByEvent.get(eid) || [];
      const showCounts = Boolean(r.show_vote_counts ?? 1);
      const showPct = Boolean(r.show_percentages ?? 1);
      const rankingMode = String(r.ranking_mode ?? 'full');
      const resultsTiming = String(r.results_timing ?? 'live');
      const showMedia = Boolean(r.show_candidate_media ?? 1);
      const canReveal = resultsTiming === 'live' || String(r.status) === 'ended';
      const totalVotesRaw = Number(r.total_votes ?? 0);

      const previewPhotos = showMedia
        ? cands
            .map((c) => String(c.photo || ''))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      let leader: {
        name: string;
        photo: string;
        percentage: number | null;
        votes: number | null;
      } | null = null;

      if (
        String(r.type) !== 'ticket' &&
        canReveal &&
        rankingMode !== 'none' &&
        cands.length > 0 &&
        totalVotesRaw > 0
      ) {
        const top = cands[0];
        const topVotes = Number(top.votes_sum ?? 0);
        if (topVotes > 0) {
          leader = {
            name: String(top.name),
            photo: showMedia ? String(top.photo || '') : 'svg:HIDDEN',
            percentage: showPct ? Math.round((topVotes / totalVotesRaw) * 1000) / 10 : null,
            votes: showCounts ? topVotes : null,
          };
        }
      }

      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        description: r.description,
        organization_id: String(r.organization_id || ''),
        organization_slug: String(r.organization_slug || ''),
        organization_name: String(r.organization_name || ''),
        organization_logo: String(r.organization_logo || ''),
        country: r.country,
        city: r.city,
        venue: r.venue || '',
        category_tag: r.category_tag,
        type: r.type,
        vote_mode: r.vote_mode || 'paid',
        status: r.status,
        starts_at: r.starts_at,
        ends_at: r.ends_at,
        cover_image: r.cover_image,
        vote_price: Number(r.show_vote_price ?? 1) ? Number(r.vote_price) : null,
        currency: r.currency,
        is_featured: Boolean(r.is_featured),
        total_votes: canReveal && Number(r.show_total_votes ?? 1) ? totalVotesRaw : null,
        candidate_count: Number(r.candidate_count),
        show_countdown: Boolean(r.show_countdown ?? 1),
        show_participation_gauge: Boolean(r.show_participation_gauge ?? 1),
        vote_target_goal: Number(r.vote_target_goal ?? 10000),
        results_hidden: !canReveal || rankingMode === 'none',
        preview_photos: previewPhotos,
        leader,
      };
    });
  }

  router.get('/home', async (_req, res) => {
    const eventsRes = await db.execute(
      `SELECT e.*, o.name as organization_name, o.logo as organization_logo, o.slug as organization_slug,
        (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.event_id = e.id AND v.cancelled = 0) as total_votes,
        (SELECT COUNT(DISTINCT c.id) FROM candidates c WHERE c.event_id = e.id AND c.active = 1) as candidate_count,
        es.show_vote_price, es.show_total_votes, es.show_vote_counts, es.show_percentages,
        es.ranking_mode, es.results_timing, es.show_candidate_media,
        es.show_countdown, es.show_participation_gauge, es.vote_target_goal
       FROM events e
       JOIN organizations o ON e.organization_id = o.id
       LEFT JOIN event_settings es ON es.event_id = e.id
       WHERE e.status IN ('live', 'upcoming', 'ended')
         AND COALESCE(e.visibility, 'public') != 'unlisted'
       ORDER BY e.is_featured DESC, e.created_at DESC`
    );

    const [events, liveEventsRes, totalVotesRes, totalTicketsRes, countriesRes, blogRes] = await Promise.all([
      enrichPublicEvents(eventsRes.rows as unknown as Record<string, unknown>[]),
      db.execute(`SELECT COUNT(*) AS cnt FROM events WHERE status IN ('live', 'upcoming') AND type != 'donation'`),
      db.execute(`SELECT COALESCE(SUM(quantity), 0) as cnt FROM votes WHERE cancelled = 0`),
      db.execute(`SELECT COUNT(*) as cnt FROM tickets`),
      db.execute(`SELECT COUNT(DISTINCT country) as cnt FROM events WHERE status IN ('live', 'upcoming', 'ended')`),
      db.execute(`SELECT * FROM blog_posts ORDER BY published_at DESC LIMIT 3`),
    ]);

    const featured = events.find((e) => e.is_featured) || events[0] || null;

    res.json({
      featured,
      events,
      stats: {
        totalVotes: Number(totalVotesRes.rows[0]?.cnt ?? 0),
        totalEvents: events.length,
        liveEvents: Number(liveEventsRes.rows[0]?.cnt ?? 0),
        totalCountries: Number(countriesRes.rows[0]?.cnt ?? 0),
        totalTickets: Number(totalTicketsRes.rows[0]?.cnt ?? 0),
      },
      blogPosts: blogRes.rows,
    });
  });

  router.get('/events', async (req, res) => {
    const type = sanitizeText(req.query.type);
    const country = sanitizeText(req.query.country);
    const status = sanitizeText(req.query.status);
    const category = sanitizeText(req.query.category);
    const q = sanitizeText(req.query.q).toLowerCase();
    const sort = sanitizeText(req.query.sort) || 'recent';

    let sql = `SELECT e.*, o.name as organization_name, o.logo as organization_logo, o.slug as organization_slug,
      (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.event_id = e.id AND v.cancelled = 0) as total_votes,
      (SELECT COUNT(DISTINCT c.id) FROM candidates c WHERE c.event_id = e.id AND c.active = 1) as candidate_count,
      es.show_vote_price, es.show_total_votes, es.show_vote_counts, es.show_percentages,
      es.ranking_mode, es.results_timing, es.show_candidate_media,
      es.show_countdown, es.show_participation_gauge, es.vote_target_goal
      FROM events e
      JOIN organizations o ON e.organization_id = o.id
      LEFT JOIN event_settings es ON es.event_id = e.id
      WHERE e.status IN ('live', 'upcoming', 'ended')
        AND COALESCE(e.visibility, 'public') != 'unlisted'`;
    const args: (string | number)[] = [];

    if (type && type !== 'all') {
      if (type === 'vote') sql += ` AND e.type IN ('vote', 'both')`;
      else if (type === 'ticket') sql += ` AND e.type IN ('ticket', 'both')`;
      else if (type === 'donation') sql += ` AND e.type = 'donation'`;
    }
    if (country && country !== 'all') {
      sql += ` AND e.country = ?`;
      args.push(country);
    }
    if (status && status !== 'all') {
      sql += ` AND e.status = ?`;
      args.push(status);
    }
    if (category && category !== 'all') {
      sql += ` AND e.category_tag = ?`;
      args.push(category);
    }

    if (sort === 'closing_soon') {
      sql += ` ORDER BY CASE WHEN e.status = 'live' THEN 0 ELSE 1 END, e.ends_at ASC`;
    } else if (sort === 'popular') {
      sql += ` ORDER BY total_votes DESC`;
    } else {
      sql += ` ORDER BY e.is_featured DESC, e.created_at DESC`;
    }

    const rowsRes = await db.execute({ sql, args });
    let items = await enrichPublicEvents(rowsRes.rows as unknown as Record<string, unknown>[]);

    if (q) {
      items = items.filter(
        (e) =>
          String(e.title).toLowerCase().includes(q) ||
          String(e.city).toLowerCase().includes(q) ||
          String(e.category_tag).toLowerCase().includes(q) ||
          String(e.organization_name).toLowerCase().includes(q)
      );
    }

    res.json({ events: items });
  });

  // Public single event endpoint enforcing EVERY Section 5.3 visibility rule
  router.get('/events/:slug', async (req, res) => {
    const slug = sanitizeText(req.params.slug);
    const evRes = await db.execute({
      sql: `SELECT e.*, o.name as organization_name, o.logo as organization_logo, o.slug as organization_slug FROM events e JOIN organizations o ON e.organization_id = o.id WHERE e.slug = ? AND e.status IN ('live', 'upcoming', 'ended')`,
      args: [slug],
    });
    const ev = evRes.rows[0];
    if (!ev) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }

    // Track public page visit lightly for organizer Audience analytics
    try {
      const ua = String(req.headers['user-agent'] || '');
      const device = /mobile|android|iphone|ipad/i.test(ua) ? 'Mobile' : 'Ordinateur';
      const ref = String(req.headers.referer || '');
      let source = 'Accès direct';
      if (ref.includes('whatsapp') || ref.includes('wa.me')) source = 'WhatsApp';
      else if (ref.includes('facebook') || ref.includes('fb.')) source = 'Facebook';
      else if (ref.includes('instagram')) source = 'Instagram';
      else if (ref && !ref.includes(String(req.headers.host || 'localhost'))) source = 'Lien externe';
      await db.execute({
        sql: `INSERT INTO event_visits (id, event_id, visitor_hash, source, country, device, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          generateId('vis'),
          ev.id,
          hashFingerprint(`${req.ip || '0.0.0.0'}:${ua.slice(0, 60)}`),
          source,
          String(ev.country || 'BJ'),
          device,
          new Date().toISOString(),
        ],
      });
    } catch {
      // Ignore analytics error
    }

    const setRes = await db.execute({ sql: `SELECT * FROM event_settings WHERE event_id = ?`, args: [ev.id] });
    const s = setRes.rows[0] || {};
    const settings = {
      show_vote_counts: Boolean(s.show_vote_counts ?? 1),
      show_percentages: Boolean(s.show_percentages ?? 1),
      ranking_mode: String(s.ranking_mode ?? 'full') as 'full' | 'top3' | 'none',
      results_timing: String(s.results_timing ?? 'live') as 'live' | 'after_close',
      show_total_votes: Boolean(s.show_total_votes ?? 1),
      show_voter_count: Boolean(s.show_voter_count ?? 1),
      show_countdown: Boolean(s.show_countdown ?? 1),
      show_candidate_media: Boolean(s.show_candidate_media ?? 1),
      show_sponsors: Boolean(s.show_sponsors ?? 1),
      show_live_feed: Boolean(s.show_live_feed ?? 1),
      show_participation_gauge: Boolean(s.show_participation_gauge ?? 1),
      allow_candidate_share: Boolean(s.allow_candidate_share ?? 1),
      show_vote_price: Boolean(s.show_vote_price ?? 1),
      enable_final_results_page: Boolean(s.enable_final_results_page ?? 1),
      allow_daily_free_vote: Boolean(s.allow_daily_free_vote ?? 1),
      max_votes_per_person: Number(s.max_votes_per_person ?? 0),
      vote_target_goal: Number(s.vote_target_goal ?? 10000),
    };

    const canRevealResults = settings.results_timing === 'live' || ev.status === 'ended';

    const categoriesRes = await db.execute({
      sql: `SELECT * FROM categories WHERE event_id = ? ORDER BY sort_order ASC`,
      args: [ev.id],
    });

    const candidatesRes = await db.execute({
      sql: `SELECT c.*,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum
            FROM candidates c
            WHERE c.event_id = ? AND c.active = 1
            ORDER BY c.number ASC`,
      args: [ev.id],
    });

    const totalVotesAll = candidatesRes.rows.reduce((acc, row) => acc + Number(row.votes_sum), 0);
    const voterCountRes = await db.execute({
      sql: `SELECT COUNT(DISTINCT phone_hash) as cnt FROM votes WHERE event_id = ? AND cancelled = 0`,
      args: [ev.id],
    });
    const voterCount = Number(voterCountRes.rows[0]?.cnt ?? 0);

    // Compute ranking only when allowed
    const sortedForRank = [...candidatesRes.rows].sort((a, b) => Number(b.votes_sum) - Number(a.votes_sum));
    const rankMap = new Map<string, number>();
    sortedForRank.forEach((row, idx) => rankMap.set(String(row.id), idx + 1));

    const candidates = candidatesRes.rows.map((c) => {
      const rawVotes = Number(c.votes_sum);
      const pct = totalVotesAll > 0 ? Math.round((rawVotes / totalVotesAll) * 1000) / 10 : 0;
      const rank = rankMap.get(String(c.id)) ?? 0;
      return {
        id: c.id,
        category_id: c.category_id,
        number: c.number,
        name: c.name,
        bio: c.bio,
        photo: settings.show_candidate_media ? c.photo : 'svg:HIDDEN',
        video_url: settings.show_candidate_media ? c.video_url : '',
        slug: c.slug,
        jury_score: canRevealResults ? Number(c.jury_score) : null,
        votes: canRevealResults && settings.show_vote_counts ? rawVotes : null,
        percentage: canRevealResults && settings.show_percentages ? pct : null,
        rank: canRevealResults && settings.ranking_mode !== 'none' ? rank : null,
      };
    });

    let leaderboard: typeof candidates = [];
    if (canRevealResults && settings.ranking_mode !== 'none') {
      const sorted = [...candidates].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
      leaderboard = settings.ranking_mode === 'top3' ? sorted.slice(0, 3) : sorted;
    }

    const packsRes = await db.execute({
      sql: `SELECT id, quantity, price, label FROM vote_packs WHERE event_id = ? ORDER BY quantity ASC`,
      args: [ev.id],
    });

    const ticketTypesRes = await db.execute({
      sql: `SELECT id, name, description, price, stock, sold_count, sales_start, sales_end, COALESCE(max_per_order, 10) as max_per_order FROM ticket_types WHERE event_id = ? ORDER BY price ASC`,
      args: [ev.id],
    });

    const sponsorsRes = settings.show_sponsors
      ? await db.execute({ sql: `SELECT id, name, logo_text, link, tier FROM sponsors WHERE event_id = ?`, args: [ev.id] })
      : { rows: [] };

    const feedRes = settings.show_live_feed && canRevealResults
      ? await db.execute({
          sql: `SELECT v.id, v.quantity, v.source, v.country, v.created_at, c.name as candidate_name
                FROM votes v JOIN candidates c ON v.candidate_id = c.id
                WHERE v.event_id = ? AND v.cancelled = 0
                ORDER BY v.created_at DESC LIMIT 8`,
          args: [ev.id],
        })
      : { rows: [] };

    res.json({
      event: {
        id: ev.id,
        slug: ev.slug,
        title: ev.title,
        description: ev.description,
        rules_text: ev.rules_text || '',
        organization_id: String(ev.organization_id || ''),
        organization_slug: String(ev.organization_slug || ''),
        organization_name: ev.organization_name,
        organization_logo: String(ev.organization_logo || ''),
        country: ev.country,
        city: ev.city,
        venue: ev.venue || '',
        address: ev.address || '',
        category_tag: ev.category_tag,
        type: ev.type,
        vote_mode: ev.vote_mode || 'paid',
        visibility: ev.visibility || 'public',
        status: ev.status,
        starts_at: ev.starts_at,
        ends_at: ev.ends_at,
        cover_image: ev.cover_image,
        badge_enabled: Number(ev.badge_enabled || 0),
        vote_price: settings.show_vote_price ? Number(ev.vote_price) : Number(ev.vote_price),
        currency: ev.currency,
        stage_mode: ev.stage_mode,
        current_stage: ev.current_stage,
        jury_weight_pct: Number(ev.jury_weight_pct),
        total_votes: canRevealResults && settings.show_total_votes ? totalVotesAll : null,
        voter_count: canRevealResults && settings.show_voter_count ? voterCount : null,
      },
      settings,
      categories: categoriesRes.rows,
      candidates,
      leaderboard,
      votePacks: packsRes.rows.map((p) => ({
        id: p.id,
        quantity: Number(p.quantity),
        price: Number(p.price),
        label: p.label,
      })),
      ticketTypes: ticketTypesRes.rows.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        price: Number(t.price),
        remaining: Math.max(0, Number(t.stock) - Number(t.sold_count)),
        stock: Number(t.stock),
        max_per_order: Number(t.max_per_order ?? 10),
        sales_start: t.sales_start,
        sales_end: t.sales_end,
      })),
      sponsors: sponsorsRes.rows,
      liveFeed: feedRes.rows,
    });
  });

  router.get('/events/:slug/badge-cover', async (req, res) => {
    const result = await db.execute({
      sql: `SELECT cover_image FROM events
            WHERE slug = ? AND type IN ('ticket', 'both') AND badge_enabled = 1
              AND status IN ('live', 'upcoming')`,
      args: [sanitizeText(req.params.slug, 160)],
    });
    const coverUrl = String(result.rows[0]?.cover_image || '');
    const publicBase = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
    if (!coverUrl || !publicBase || !coverUrl.startsWith(`${publicBase}/`)) {
      res.status(404).json({ error: 'Image de couverture indisponible.' });
      return;
    }

    let key: string;
    try {
      key = decodeURIComponent(coverUrl.slice(publicBase.length + 1));
    } catch {
      res.status(400).json({ error: 'URL de couverture invalide.' });
      return;
    }
    try {
      const image = await getPublicR2Object(key);
      if (!image.contentType.startsWith('image/')) {
        res.status(415).json({ error: 'Le fichier de couverture n’est pas une image.' });
        return;
      }
      res.setHeader('Content-Type', image.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.send(Buffer.from(image.body));
    } catch (error) {
      console.error('Unable to proxy public badge cover from R2:', error);
      res.status(502).json({ error: 'Impossible de charger la couverture de cet événement.' });
    }
  });

  // Public Organizer Profile Endpoint
  router.get('/organizers/:id', async (req, res) => {
    const id = sanitizeText(req.params.id);
    const orgRes = await db.execute({
      sql: `SELECT id, slug, name, logo, country, created_at FROM organizations WHERE (id = ? OR slug = ?) AND status = 'active'`,
      args: [id, id],
    });
    const org = orgRes.rows[0];
    if (!org) {
      res.status(404).json({ error: 'Organisateur introuvable.' });
      return;
    }

    const eventsRes = await db.execute({
      sql: `SELECT e.*, o.name as organization_name, o.logo as organization_logo, o.slug as organization_slug,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.event_id = e.id AND v.cancelled = 0) as total_votes,
              (SELECT COUNT(DISTINCT c.id) FROM candidates c WHERE c.event_id = e.id AND c.active = 1) as candidate_count,
              es.show_vote_price, es.show_total_votes, es.show_vote_counts, es.show_percentages,
              es.ranking_mode, es.results_timing, es.show_candidate_media,
              es.show_countdown, es.show_participation_gauge, es.vote_target_goal
            FROM events e
            JOIN organizations o ON e.organization_id = o.id
            LEFT JOIN event_settings es ON es.event_id = e.id
            WHERE e.organization_id = ?
              AND e.status IN ('live', 'upcoming', 'ended')
              AND COALESCE(e.visibility, 'public') != 'unlisted'
            ORDER BY e.created_at DESC`,
      args: [org.id],
    });

    const events = await enrichPublicEvents(eventsRes.rows as unknown as Record<string, unknown>[]);
    res.json({
      organizer: {
        id: String(org.id),
        slug: String(org.slug || ''),
        name: String(org.name || ''),
        logo: String(org.logo || ''),
        country: String(org.country || 'BJ'),
        created_at: String(org.created_at || ''),
      },
      events,
    });
  });

  router.get('/events/:slug/candidates/:candidateSlug', async (req, res) => {
    const eventSlug = sanitizeText(req.params.slug);
    const candSlug = sanitizeText(req.params.candidateSlug);

    const evRes = await db.execute({
      sql: `SELECT e.*, o.name as organization_name FROM events e JOIN organizations o ON e.organization_id = o.id WHERE e.slug = ?`,
      args: [eventSlug],
    });
    const ev = evRes.rows[0];
    if (!ev) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }
    const candRes = await db.execute({
      sql: `SELECT c.*, cat.name as category_name,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum
            FROM candidates c
            JOIN categories cat ON c.category_id = cat.id
            WHERE c.event_id = ? AND c.slug = ? AND c.active = 1`,
      args: [ev.id, candSlug],
    });
    const cand = candRes.rows[0];
    if (!cand) {
      res.status(404).json({ error: 'Candidat introuvable.' });
      return;
    }

    const setRes = await db.execute({ sql: `SELECT * FROM event_settings WHERE event_id = ?`, args: [ev.id] });
    const s = setRes.rows[0] || {};
    const rankingMode = String(s.ranking_mode ?? 'full');
    const canReveal = String(s.results_timing ?? 'live') === 'live' || ev.status === 'ended';
    const showCounts = Boolean(s.show_vote_counts ?? 1);
    const showPercentages = Boolean(s.show_percentages ?? 1);

    const allCandsRes = await db.execute({
      sql: `SELECT c.id, c.number,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum
            FROM candidates c
            WHERE c.event_id = ? AND c.active = 1
            ORDER BY votes_sum DESC, c.number ASC`,
      args: [ev.id],
    });
    const rankedRows = allCandsRes.rows;
    const candIdx = rankedRows.findIndex((r) => String(r.id) === String(cand.id));
    const totalCandidates = rankedRows.length;
    const totalAll = rankedRows.reduce((sum, r) => sum + Number(r.votes_sum ?? 0), 0);
    const rawVotes = Number(cand.votes_sum);

    const rank = canReveal && rankingMode !== 'none' && candIdx >= 0 ? candIdx + 1 : null;
    const votesToNext =
      rank !== null && rank > 1 && canReveal && showCounts
        ? Math.max(0, Number(rankedRows[candIdx - 1].votes_sum ?? 0) - rawVotes)
        : null;

    const packsRes = await db.execute({
      sql: `SELECT id, quantity, price, label FROM vote_packs WHERE event_id = ? ORDER BY quantity ASC`,
      args: [ev.id],
    });

    res.json({
      event: {
        id: ev.id,
        slug: ev.slug,
        title: ev.title,
        country: ev.country,
        city: ev.city,
        status: ev.status,
        vote_mode: ev.vote_mode || 'paid',
        ends_at: ev.ends_at,
        vote_price: Number(ev.vote_price),
        currency: ev.currency,
        organization_name: ev.organization_name,
      },
      settings: {
        show_vote_counts: showCounts,
        show_percentages: showPercentages,
        ranking_mode: rankingMode,
        results_timing: String(s.results_timing ?? 'live'),
        show_candidate_media: Boolean(s.show_candidate_media ?? 1),
        allow_candidate_share: Boolean(s.allow_candidate_share ?? 1),
        allow_daily_free_vote: Boolean(s.allow_daily_free_vote ?? 1),
        show_vote_price: Boolean(s.show_vote_price ?? 1),
      },
      candidate: {
        id: cand.id,
        number: cand.number,
        name: cand.name,
        bio: cand.bio,
        photo: Boolean(s.show_candidate_media ?? 1) ? cand.photo : 'svg:HIDDEN',
        video_url: Boolean(s.show_candidate_media ?? 1) ? cand.video_url : '',
        slug: cand.slug,
        category_name: cand.category_name,
        votes: canReveal && showCounts ? rawVotes : null,
        percentage:
          canReveal && showPercentages && totalAll > 0
            ? Math.round((rawVotes / totalAll) * 1000) / 10
            : null,
        rank,
        total_candidates: totalCandidates,
        votes_to_next: votesToNext,
      },
      votePacks: packsRes.rows,
    });
  });

  // ================= FREE DAILY VOTE =================
  router.post('/votes/free', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`free:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives. Veuillez patienter une minute.' });
      return;
    }

    const { eventId, candidateId, captchaAnswer, captchaExpected, deviceToken } = req.body || {};
    if (!eventId || !candidateId) {
      res.status(400).json({ error: 'Paramètres manquants.' });
      return;
    }
    if (Number(captchaAnswer) !== Number(captchaExpected) || Number.isNaN(Number(captchaExpected))) {
      res.status(400).json({ error: 'Vérification anti-robot incorrecte.' });
      return;
    }

    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ? AND status IN ('live', 'upcoming')`, args: [eventId] });
    const ev = evRes.rows[0];
    if (!ev) {
      res.status(400).json({ error: 'Les votes sont fermés pour cet événement.' });
      return;
    }
    if (Date.now() < new Date(String(ev.starts_at)).getTime() || Date.now() >= new Date(String(ev.ends_at)).getTime()) {
      res.status(400).json({ error: 'Les votes ne sont pas ouverts à cette date.' });
      return;
    }
    const setRes = await db.execute({ sql: `SELECT allow_daily_free_vote FROM event_settings WHERE event_id = ?`, args: [eventId] });
    if (!Number(setRes.rows[0]?.allow_daily_free_vote ?? 0)) {
      res.status(403).json({ error: 'Le vote gratuit quotidien n’est pas activé pour cet événement.' });
      return;
    }

    const day = new Date().toISOString().slice(0, 10);
    const fp = hashFingerprint(`${ip}:${sanitizeText(deviceToken, 64)}`);

    const existing = await db.execute({
      sql: `SELECT id FROM free_votes WHERE event_id = ? AND fingerprint = ? AND day = ?`,
      args: [eventId, fp, day],
    });
    if (existing.rows.length > 0) {
      res.status(409).json({ error: "Vous avez déjà utilisé votre vote gratuit aujourd'hui pour cet événement." });
      return;
    }

    const nowIso = new Date().toISOString();
    await db.execute({
      sql: `INSERT INTO free_votes (id, event_id, candidate_id, fingerprint, day, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [generateId('fv'), eventId, candidateId, fp, day, nowIso],
    });
    await db.execute({
      sql: `INSERT INTO votes (id, order_id, event_id, candidate_id, quantity, source, anonymized_fingerprint, phone_hash, country, flagged, cancelled, created_at)
            VALUES (?, 'FREE', ?, ?, 1, 'free', ?, ?, ?, 0, 0, ?)`,
      args: [generateId('vote'), eventId, candidateId, fp, fp, String(ev.country || 'BJ'), nowIso],
    });

    res.json({ ok: true, message: 'Votre vote gratuit quotidien a été enregistré avec succès.' });
  });

  // ================= ORDERS, RETRY & WEBHOOKS =================
  router.post('/orders', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`order:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Trop de requêtes. Réessayez dans quelques instants.' });
      return;
    }

    const { eventId, type, candidateId, quantity, items, phone, email, buyerName, paymentMethod, promoCode, idempotencyKey } =
      req.body || {};

    const cleanPhone = phone ? sanitizePhone(String(phone)) : '';
    if (cleanPhone && cleanPhone.length < 8) {
      res.status(400).json({ error: 'Le numéro de téléphone saisi est invalide.' });
      return;
    }
    const cleanEmail = sanitizeText(email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Une adresse e-mail valide est obligatoire pour le paiement.' });
      return;
    }
    const cleanBuyerName = sanitizeText(buyerName, 120);
    if (cleanBuyerName.length < 2) {
      res.status(400).json({ error: 'Le nom complet du client est obligatoire pour le paiement.' });
      return;
    }

    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    const validEventType =
      (type === 'vote' && ['vote', 'both'].includes(String(ev?.type))) ||
      (type === 'ticket' && ['ticket', 'both'].includes(String(ev?.type))) ||
      (type === 'donation' && String(ev?.type) === 'donation');
    if (
      !ev ||
      !validEventType ||
      !['live', 'upcoming'].includes(String(ev.status)) ||
      (type === 'ticket' && Date.now() >= new Date(String(ev.ends_at)).getTime()) ||
      (type === 'vote' &&
        (Date.now() < new Date(String(ev.starts_at)).getTime() ||
          Date.now() >= new Date(String(ev.ends_at)).getTime()))
    ) {
      res.status(400).json({ error: "Cet événement n'accepte pas de paiements actuellement." });
      return;
    }

    const idemKey = sanitizeText(idempotencyKey, 80) || generateId('idem');
    const existingOrder = await db.execute({ sql: `SELECT * FROM orders WHERE idempotency_key = ?`, args: [idemKey] });
    if (existingOrder.rows[0]) {
      const o = existingOrder.rows[0];
      res.json({
        orderId: o.id,
        status: o.status,
        amount: Number(o.amount),
        currency: o.currency,
        aggregatorRef: o.aggregator_ref,
        checkoutUrl: o.status === 'pending' ? o.saspay_checkout_url : null,
        provider: clientPaymentProvider(String(o.payment_provider)),
      });
      return;
    }

    let computedAmount = 0;
    let discountAmount = 0;
    let meta: Record<string, unknown> = { fingerprint: hashFingerprint(`${ip}:${cleanPhone}`) };

    if (type === 'vote') {
      if (String(ev.vote_mode || 'paid') === 'free') {
        res.status(400).json({ error: 'Ce vote est exclusivement gratuit.' });
        return;
      }
      const requestedQuantity = Number(quantity ?? 1);
      if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 5000) {
        res.status(400).json({ error: 'La quantité de votes demandée est invalide.' });
        return;
      }
      const qty = requestedQuantity;
      const candRes = await db.execute({
        sql: `SELECT id, name FROM candidates WHERE id = ? AND event_id = ? AND active = 1`,
        args: [candidateId, eventId],
      });
      if (!candRes.rows[0]) {
        res.status(404).json({ error: 'Candidat introuvable.' });
        return;
      }
      // Enforce max_votes_per_person if set
      const setRes = await db.execute({ sql: `SELECT max_votes_per_person FROM event_settings WHERE event_id = ?`, args: [eventId] });
      const maxPerPerson = Number(setRes.rows[0]?.max_votes_per_person ?? 0);
      if (maxPerPerson > 0) {
        const prevVotes = await db.execute({
          sql: `SELECT COALESCE(SUM(quantity), 0) as cnt FROM votes WHERE event_id = ? AND phone_hash = ? AND cancelled = 0`,
          args: [eventId, hashFingerprint(cleanPhone)],
        });
        if (Number(prevVotes.rows[0]?.cnt ?? 0) + qty > maxPerPerson) {
          res.status(400).json({ error: `Limite atteinte : maximum ${maxPerPerson} votes par numéro pour cet événement.` });
          return;
        }
      }
      computedAmount = qty * Number(ev.vote_price);
      if (!Number.isSafeInteger(computedAmount) || computedAmount < VOTE_MIN_AMOUNT) {
        res.status(400).json({
          error: `Le montant minimum pour un achat de votes est de ${VOTE_MIN_AMOUNT.toLocaleString('fr-FR')} XOF.`,
        });
        return;
      }
      meta = { ...meta, candidateId, candidateName: candRes.rows[0].name, quantity: qty };
    } else if (type === 'ticket') {
      const requestedItems = Array.isArray(items) ? items : [];
      if (requestedItems.length === 0) {
        res.status(400).json({ error: 'Sélectionnez au moins un billet.' });
        return;
      }
      const verifiedItems: { ticketTypeId: string; name: string; quantity: number; unitPrice: number }[] = [];
      for (const it of requestedItems) {
        const ttRes = await db.execute({
          sql: `SELECT * FROM ticket_types WHERE id = ? AND event_id = ?`,
          args: [it.ticketTypeId, eventId],
        });
        const tt = ttRes.rows[0];
        if (!tt) {
          res.status(404).json({ error: 'Catégorie de billet introuvable.' });
          return;
        }
        const now = Date.now();
        if (
          (tt.sales_start && now < new Date(String(tt.sales_start)).getTime()) ||
          (tt.sales_end && now >= new Date(String(tt.sales_end)).getTime())
        ) {
          res.status(400).json({ error: `La vente de billets « ${tt.name} » n'est pas ouverte.` });
          return;
        }
        const maxPerOrder = Math.max(1, Number(tt.max_per_order ?? 10));
        const requestedQuantity = Number(it.quantity ?? 0);
        if (!Number.isInteger(requestedQuantity) || requestedQuantity < 0 || requestedQuantity > maxPerOrder) {
          res.status(400).json({ error: `La quantité demandée pour « ${tt.name} » est invalide.` });
          return;
        }
        const qty = requestedQuantity;
        if (qty <= 0) continue;
        const remaining = Number(tt.stock) - Number(tt.sold_count);
        if (qty > remaining) {
          res.status(409).json({ error: `Stock insuffisant pour ${tt.name} (${remaining} restants).` });
          return;
        }
        computedAmount += qty * Number(tt.price);
        verifiedItems.push({
          ticketTypeId: String(tt.id),
          name: String(tt.name),
          quantity: qty,
          unitPrice: Number(tt.price),
        });
      }
      if (verifiedItems.length === 0) {
        res.status(400).json({ error: 'Sélectionnez au moins un billet.' });
        return;
      }
      if (promoCode) {
        const promoRes = await db.execute({
          sql: `SELECT * FROM promo_codes WHERE event_id = ? AND UPPER(code) = UPPER(?) AND active = 1 AND used_count < max_uses`,
          args: [eventId, sanitizeText(promoCode, 40)],
        });
        const promo = promoRes.rows[0];
        if (promo) {
          discountAmount = Math.round((computedAmount * Number(promo.discount_pct)) / 100);
          computedAmount = Math.max(0, computedAmount - discountAmount);
        }
      }
      meta = { ...meta, items: verifiedItems };
    } else if (type === 'donation') {
      const campaignRes = await db.execute({
        sql: `SELECT suggested_amounts_json, allow_custom_amount
              FROM donation_campaigns WHERE event_id = ?`,
        args: [eventId],
      });
      const campaign = campaignRes.rows[0];
      const amount = Number(req.body?.amount);
      const donorName = sanitizeText(req.body?.donorName, 120);
      const anonymous = Boolean(req.body?.anonymous);
      let suggestedAmounts: number[] = [];
      try {
        suggestedAmounts = JSON.parse(String(campaign?.suggested_amounts_json || '[]')) as number[];
      } catch (error) {
        console.error('Invalid suggested donation amounts:', eventId, error);
      }
      if (
        !campaign ||
        !Number.isSafeInteger(amount) ||
        amount < 100 ||
        amount > 1_000_000_000 ||
        (!Boolean(campaign.allow_custom_amount) && !suggestedAmounts.includes(amount)) ||
        (!anonymous && donorName.length < 2)
      ) {
        res.status(400).json({ error: 'Vérifiez le montant et le nom du donateur.' });
        return;
      }
      computedAmount = amount;
      if (!anonymous && donorName.length < 2) {
        res.status(400).json({ error: 'Le prénom et le nom du donateur sont obligatoires, même pour un don anonyme.' });
        return;
      }
      meta = { ...meta, donorName: anonymous ? 'Donateur anonyme' : donorName, anonymous };
    } else {
      res.status(400).json({ error: 'Type de commande invalide.' });
      return;
    }

    if (!Number.isSafeInteger(computedAmount) || computedAmount <= 0) {
      res.status(400).json({ error: 'Le montant de la commande est invalide.' });
      return;
    }

    const orderId = generateId('ord');
    const method = sanitizeText(paymentMethod, 32) || 'hosted_checkout';
    let provider: PaymentProvider;
    try {
      provider = getPaymentProvider();
    } catch (error) {
      if (error instanceof Error && error.message.includes('SASPAY_SECRET_KEY')) {
        res.status(503).json({ error: 'La clé SasPay configurée est invalide.' });
        return;
      }
      throw error;
    }
    if (provider.name === 'saspay' && ev.currency !== 'XOF') {
      res.status(400).json({ error: 'SasPay est configuré pour les paiements en XOF uniquement.' });
      return;
    }

    try {
      await db.execute({
        sql: `INSERT INTO orders
                (id, event_id, type, amount, currency, status, phone, email, buyer_name,
                 payment_method, aggregator_ref, idempotency_key, promo_code, discount_amount,
                 metadata_json, payment_provider, created_at)
              VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?)`,
        args: [
          orderId,
          eventId,
          type,
          computedAmount,
          ev.currency,
          cleanPhone,
          cleanEmail,
          cleanBuyerName,
          method,
          idemKey,
          sanitizeText(promoCode, 40),
          discountAmount,
          JSON.stringify(meta),
          provider.name,
          new Date().toISOString(),
        ],
      });
    } catch (error) {
      console.error('Could not save payment order:', { orderId, eventId, error });
      const details = error instanceof Error ? error.message : '';
      res.status(503).json({
        error: /no column named payment_provider|has no column named payment_provider/i.test(details)
          ? 'La base de données doit être migrée avant de prendre des paiements. Contactez l’administrateur.'
          : 'La commande n’a pas pu être enregistrée. Réessayez dans quelques instants.',
      });
      return;
    }

    let init;
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      if (provider.name === 'saspay' && !siteUrl) {
        throw new Error('NEXT_PUBLIC_SITE_URL doit être configurée pour activer SasPay.');
      }
      const returnUrl =
        provider.name === 'saspay'
          ? new URL(`/paiement/retour?commande=${encodeURIComponent(orderId)}`, siteUrl).toString()
          : '';
      init = await provider.initiatePayment({
        orderId,
        amount: computedAmount,
        currency: String(ev.currency),
        country: String(ev.country),
        phone: cleanPhone,
        email: cleanEmail,
        customerName: cleanBuyerName,
        paymentMethod: method,
        description: `${ev.title} - ${type}`,
        returnUrl,
      });
      if (init.provider === 'saspay' && !init.checkoutUrl) {
        throw new Error('SasPay n’a pas fourni checkout_url.');
      }
    } catch (error) {
      console.error('Payment checkout creation failed:', {
        orderId,
        provider: provider.name,
        status: error instanceof SasPayApiError ? error.status : undefined,
        responseBody: error instanceof SasPayApiError ? error.responseBody : undefined,
        error,
      });
      const retryableSasPayFailure =
        error instanceof SasPayApiError && (error.status === 504 || error.status >= 500);
      if (!retryableSasPayFailure) {
        await db.execute({
          sql: `UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'`,
          args: [orderId],
        });
      }
      if (error instanceof SasPayApiError) {
        res.status(retryableSasPayFailure ? 503 : error.status).json({
          error: error.userMessage(),
          orderId,
        });
        return;
      }
      if (error instanceof Error && error.message.startsWith('NEXT_PUBLIC_SITE_URL')) {
        res.status(503).json({ error: error.message });
        return;
      }
      if (error instanceof Error && error.message.includes('SASPAY_SECRET_KEY')) {
        res.status(503).json({ error: 'La clé SasPay configurée est invalide.' });
        return;
      }
      if (error instanceof Error && error.message.includes('checkout_url')) {
        res.status(502).json({ error: 'SasPay n’a pas fourni d’adresse de checkout valide. Contactez le support.' });
        return;
      }
      if (error instanceof Error && error.message.startsWith('SasPay ')) {
        res.status(502).json({ error: error.message });
        return;
      }
      res.status(502).json({ error: 'Impossible de créer la session de paiement. Réessayez.' });
      return;
    }

    await db.execute({
      sql: `UPDATE orders
            SET aggregator_ref = ?, saspay_checkout_session_id = ?, saspay_checkout_slug = ?,
                saspay_checkout_url = ?, saspay_status = ?
            WHERE id = ? AND status = 'pending'`,
      args: [
        init.aggregatorRef,
        init.checkoutSessionId ?? null,
        init.checkoutSlug ?? null,
        init.checkoutUrl ?? null,
        init.provider === 'saspay' ? 'PENDING' : null,
        orderId,
      ],
    });

    res.status(201).json({
      orderId,
      status: 'pending',
      amount: computedAmount,
      discountAmount,
      currency: ev.currency,
      aggregatorRef: init.aggregatorRef,
      instructions: init.instructions,
      provider: init.provider,
      checkoutUrl: init.checkoutUrl,
    });
  });

  // Retry failed/pending order or switch Mobile Money operator without losing selection!
  router.post('/orders/:id/retry', async (req, res) => {
    const orderId = sanitizeText(req.params.id);
    const { paymentMethod, phone } = req.body || {};
    const ordRes = await db.execute({
      sql: `SELECT o.*, e.country AS event_country
            FROM orders o JOIN events e ON e.id = o.event_id WHERE o.id = ?`,
      args: [orderId],
    });
    const order = ordRes.rows[0];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.status === 'paid') {
      res.json({ orderId, status: 'paid' });
      return;
    }

    const newMethod = sanitizeText(paymentMethod, 32) || String(order.payment_method);
    const newPhone = phone ? sanitizePhone(String(phone)) : String(order.phone);
    if (order.payment_provider === 'sandbox' && !isSandboxWebhookSimulationAllowed()) {
      res.status(409).json({ error: 'Cette commande sandbox ne peut pas être relancée avec la configuration de paiement actuelle.' });
      return;
    }
    let provider: PaymentProvider = new SandboxPaymentProvider();
    if (order.payment_provider === 'saspay') {
      const secretKey = process.env.SASPAY_SECRET_KEY?.trim();
      if (!secretKey) {
        res.status(503).json({ error: 'La clé SasPay est nécessaire pour relancer cette commande.' });
        return;
      }
      if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
        res.status(503).json({ error: 'La configuration SasPay ne permet pas de relancer ce paiement.' });
        return;
      }
      provider = getPaymentProvider();
      if (order.status === 'pending' && order.saspay_checkout_url) {
        res.json({
          orderId,
          status: 'pending',
          provider: 'saspay',
          checkoutUrl: order.saspay_checkout_url,
        });
        return;
      }
      if (order.status === 'pending' && !order.saspay_checkout_url) {
        // Continue: create a new session only when no pending checkout URL is stored.
      }
    }

    let init;
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      if (order.payment_provider === 'saspay' && !siteUrl) {
        res.status(503).json({ error: 'NEXT_PUBLIC_SITE_URL doit être configurée pour activer SasPay.' });
        return;
      }
      const returnUrl =
        order.payment_provider === 'saspay'
          ? new URL(`/paiement/retour?commande=${encodeURIComponent(orderId)}`, siteUrl).toString()
          : '';
      init = await provider.initiatePayment({
        orderId,
        amount: Number(order.amount),
        currency: String(order.currency),
        country: String(order.event_country || 'BJ'),
        phone: newPhone,
        email: String(order.email || ''),
        customerName: String(order.buyer_name || ''),
        paymentMethod: newMethod,
        description: `Relance ${orderId}`,
        returnUrl,
      });
    } catch (error) {
      if (error instanceof SasPayApiError) {
        res.status(error.status).json({ error: error.userMessage() });
        return;
      }
      res.status(502).json({ error: 'Impossible de créer une nouvelle session de paiement. Réessayez.' });
      return;
    }

    await db.execute({
      sql: `UPDATE orders
            SET status = 'pending', payment_method = ?, phone = ?, aggregator_ref = ?,
                saspay_checkout_session_id = ?, saspay_checkout_slug = ?, saspay_checkout_url = ?,
                saspay_transaction_id = NULL, saspay_reference = NULL, saspay_status = ?
            WHERE id = ?`,
      args: [
        newMethod,
        newPhone,
        init.aggregatorRef,
        init.checkoutSessionId ?? null,
        init.checkoutSlug ?? null,
        init.checkoutUrl ?? null,
        init.provider === 'saspay' ? 'PENDING' : null,
        orderId,
      ],
    });

    res.json({
      orderId,
      status: 'pending',
      paymentMethod: newMethod,
      aggregatorRef: init.aggregatorRef,
      instructions: init.instructions,
      provider: init.provider,
      checkoutUrl: init.checkoutUrl,
    });
  });

  router.get('/orders/:id', async (req, res) => {
    const orderId = sanitizeText(req.params.id);
    const ordRes = await db.execute({ sql: `SELECT * FROM orders WHERE id = ?`, args: [orderId] });
    let order = ordRes.rows[0];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.payment_provider === 'saspay' && order.status === 'pending') {
      const reconciliation = await reconcilePendingSasPayOrders(orderId);
      if (reconciliation.failedErrors.has(orderId)) {
        res.status(503).json({ error: 'Le statut du paiement est temporairement indisponible.' });
        return;
      }
      const latest = await db.execute({ sql: 'SELECT * FROM orders WHERE id = ?', args: [orderId] });
      order = latest.rows[0];
    }
    const ticketsRes =
      order.type === 'ticket' && order.status === 'paid'
        ? await db.execute({
            sql: `SELECT t.*, tt.name as ticket_type_name FROM tickets t JOIN ticket_types tt ON t.ticket_type_id = tt.id WHERE t.order_id = ?`,
            args: [orderId],
          })
        : { rows: [] };

    res.json({
      order: {
        id: order.id,
        eventId: order.event_id,
        type: order.type,
        amount: Number(order.amount),
        currency: order.currency,
        status: order.status,
        paymentMethod: order.payment_method,
        aggregatorRef: order.aggregator_ref,
        metadata: JSON.parse((order.metadata_json as string) || '{}'),
        paidAt: order.paid_at,
        createdAt: order.created_at,
      },
      tickets: ticketsRes.rows,
    });
  });

  router.get('/orders/:id/payment-status', async (req, res) => {
    const orderId = sanitizeText(req.params.id, 100);
    const orderResult = await db.execute({ sql: 'SELECT * FROM orders WHERE id = ?', args: [orderId] });
    let order = orderResult.rows[0];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.payment_provider === 'saspay' && order.status === 'pending') {
      const reconciliation = await reconcilePendingSasPayOrders(orderId);
      const reconciliationError = reconciliation.failedErrors.get(orderId);
      if (reconciliationError instanceof SasPayApiError) {
        res
          .status(reconciliationError.status === 429 ? 429 : 503)
          .json({ error: reconciliationError.userMessage() });
        return;
      }
      if (reconciliationError) {
        console.error('SasPay payment status could not be refreshed:', orderId);
        res.status(503).json({ error: 'Le statut du paiement est temporairement indisponible.' });
        return;
      }
      const latest = await db.execute({ sql: 'SELECT * FROM orders WHERE id = ?', args: [orderId] });
      order = latest.rows[0];
    }
    const status =
      order.status === 'paid'
        ? 'paid'
        : order.status === 'failed'
          ? order.saspay_status === 'EXPIRED' || order.saspay_status === 'CANCELLED'
            ? 'expired'
            : 'failed'
          : 'pending';
    res.json({ orderId, status, provider: clientPaymentProvider(String(order.payment_provider)) });
  });

  const sasPayWebhookSecrets = [
    process.env.SASPAY_WEBHOOK_SECRET_LIVE?.trim(),
    process.env.SASPAY_WEBHOOK_SECRET_TEST?.trim(),
    process.env.SASPAY_WEBHOOK_SECRET?.trim(),
  ].filter((value): value is string => Boolean(value));

  const sasPayWebhookProbe = (req: Request, res: Response) => {
    console.info('SasPay webhook verification request:', {
      method: req.method,
      headers: req.headers,
      contentType: req.headers['content-type'],
      eventHeader: req.headers['x-webhook-event'],
      timestampHeader: req.headers['x-webhook-timestamp'],
      signaturePresent: Boolean(req.headers['x-webhook-signature']),
    });
    res.status(200).json({ ok: true, verified: true });
  };
  router.get('/webhooks/saspay', sasPayWebhookProbe);
  router.head('/webhooks/saspay', sasPayWebhookProbe);

  router.post('/webhooks/saspay', async (req, res) => {
    console.info('SasPay webhook request:', {
      method: req.method,
      headers: req.headers,
      contentType: req.headers['content-type'],
      eventHeader: req.headers['x-webhook-event'],
      timestampHeader: req.headers['x-webhook-timestamp'],
      signaturePresent: Boolean(req.headers['x-webhook-signature']),
    });
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const timestampHeader = req.headers['x-webhook-timestamp'];
    const signatureHeader = req.headers['x-webhook-signature'];
    const timestamp = typeof timestampHeader === 'string' ? timestampHeader : undefined;
    const signature = typeof signatureHeader === 'string' ? signatureHeader : undefined;
    const isUnsignedProbe = !timestamp && !signature;
    if (!rawBody.trim() && isUnsignedProbe) {
      res.status(200).json({ ok: true, verified: true });
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody) as unknown;
    } catch {
      if (isUnsignedProbe) {
        res.status(200).json({ ok: true, verified: true });
        return;
      }
      res.status(400).json({ error: 'Corps de webhook SasPay invalide.' });
      return;
    }
    if (isObjectRecord(payload) && typeof payload.event !== 'string' && isUnsignedProbe) {
      res.status(200).json({ ok: true, verified: true });
      return;
    }
    if (!isObjectRecord(payload) || typeof payload.event !== 'string') {
      res.status(400).json({ error: 'Événement webhook SasPay invalide.' });
      return;
    }
    const event = payload.event;
    const isPaymentEvent = event === 'transaction.success' || event === 'transaction.failed';
    if (isPaymentEvent && !verifySasPayWebhookSignature(rawBody, timestamp, signature, sasPayWebhookSecrets)) {
      console.warn('SasPay payment webhook rejected: invalid timestamp or signature.', {
        event,
        timestampPresent: Boolean(timestamp),
        signaturePresent: Boolean(signature),
      });
      res.status(403).json({ error: 'Signature webhook SasPay invalide.' });
      return;
    }
    if (event === 'webhook.test') {
      res.status(200).json({ ok: true, test: true });
      return;
    }
    if (event === 'webhook.ping') {
      res.status(200).json({ ok: true, ping: true });
      return;
    }
    if (!supportedSasPayEvents.has(event)) {
      res.status(400).json({ error: 'Type d’événement SasPay non pris en charge.' });
      return;
    }
    const data = isObjectRecord(payload.data) ? payload.data : {};
    const transactionId = typeof data.id === 'string' ? data.id : '';
    const reference = typeof data.reference === 'string' ? data.reference : '';
    console.info('SasPay webhook received:', { event, transactionId: transactionId || undefined });

    if (event !== 'transaction.success' && event !== 'transaction.failed') {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }
    const expectedStatus = event === 'transaction.success' ? 'SUCCESS' : 'FAILED';
    if (!transactionId || !reference || data.status !== expectedStatus) {
      res.status(400).json({ error: 'Données de transaction SasPay invalides.' });
      return;
    }
    let amounts: SasPayTransactionAmounts | undefined;
    if (event === 'transaction.success') {
      try {
        amounts = transactionAmountsFromWebhook(data);
      } catch {
        res.status(400).json({ error: 'Montants du webhook SasPay invalides.' });
        return;
      }
    }
    const receivedAt = new Date().toISOString();
    await db.execute({
      sql: `INSERT OR IGNORE INTO saspay_webhook_events
              (id, transaction_id, reference, event, amount, fee, charged, net_amount,
               fee_charge_mode, currency, received_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        generateId('spwh'),
        transactionId,
        reference,
        event,
        amounts?.amount ?? null,
        amounts?.fee ?? null,
        amounts?.charged ?? null,
        amounts?.netAmount ?? null,
        amounts?.feeChargeMode ?? null,
        amounts?.currency ?? (typeof data.currency === 'string' ? data.currency : null),
        receivedAt,
      ],
    });

    const storedEventResult = await db.execute({
      sql: `SELECT * FROM saspay_webhook_events WHERE transaction_id = ? AND event = ?`,
      args: [transactionId, event],
    });
    const storedEvent = storedEventResult.rows[0];
    if (!storedEvent || storedEvent.processed_at) {
      res.status(200).json({ ok: true, idempotent: true });
      return;
    }
    const orderResult = await db.execute({
      sql: `SELECT * FROM orders
            WHERE payment_provider = 'saspay'
              AND (saspay_transaction_id = ? OR saspay_reference = ?)
            LIMIT 1`,
      args: [transactionId, reference],
    });
    const order = orderResult.rows[0];
    if (!order) {
      res.status(200).json({ ok: true, awaitingSessionStatus: true });
      return;
    }
    await processSasPayWebhookEvent(String(order.id), {
      transaction_id: String(storedEvent.transaction_id),
      reference: String(storedEvent.reference),
      event: String(storedEvent.event),
      amount: typeof storedEvent.amount === 'string' ? storedEvent.amount : null,
      fee: typeof storedEvent.fee === 'string' ? storedEvent.fee : null,
      charged: typeof storedEvent.charged === 'string' ? storedEvent.charged : null,
      net_amount: typeof storedEvent.net_amount === 'string' ? storedEvent.net_amount : null,
      fee_charge_mode: typeof storedEvent.fee_charge_mode === 'string' ? storedEvent.fee_charge_mode : null,
      currency: typeof storedEvent.currency === 'string' ? storedEvent.currency : null,
    });
    res.status(200).json({ ok: true });
  });

  router.get('/cron/saspay-reconcile', async (req, res) => {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret) {
      res.status(503).json({ error: 'CRON_SECRET n’est pas configuré.' });
      return;
    }
    if (req.headers.authorization !== `Bearer ${cronSecret}`) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (!process.env.SASPAY_SECRET_KEY?.trim()) {
      res.json({ checked: 0, skipped: true });
      return;
    }
    const { checked, reconciled, failedErrors } = await reconcilePendingSasPayOrders();
    res.json({ checked, reconciled, failed: failedErrors.size });
  });

  // Signed Payment Webhook Endpoint (ONLY authoritative confirmation path)
  router.post('/webhooks/payment', async (req, res) => {
    const sig = req.headers['x-voteslab-signature'] as string | undefined;
    const rawBody = JSON.stringify(req.body);
    if (!verifyWebhookSignature(rawBody, sig)) {
      res.status(401).json({ error: 'Signature webhook invalide.' });
      return;
    }
    const { event, orderId } = req.body || {};
    if (!orderId || (event !== 'payment.succeeded' && event !== 'payment.failed')) {
      res.status(400).json({ error: 'Charge utile webhook invalide.' });
      return;
    }
    const result = await processConfirmedPayment(String(orderId), event);
    res.json(result);
  });

  // Sandbox gateway simulator: signs a genuine webhook payload on the server & invokes the same verification pipeline
  router.post('/sandbox/simulate-webhook', async (req, res) => {
    if (!isSandboxWebhookSimulationAllowed()) {
      res.status(403).json({ error: 'Simulateur disponible uniquement en mode sandbox.' });
      return;
    }
    const { orderId, outcome } = req.body || {};
    if (outcome !== 'succeeded' && outcome !== 'failed') {
      res.status(400).json({ error: 'Résultat de simulation invalide.' });
      return;
    }
    const ordRes = await db.execute({ sql: `SELECT * FROM orders WHERE id = ?`, args: [sanitizeText(orderId)] });
    const order = ordRes.rows[0];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.payment_provider !== 'sandbox') {
      res.status(403).json({ error: 'La simulation est réservée aux commandes sandbox.' });
      return;
    }
    const eventType = outcome === 'failed' ? 'payment.failed' : 'payment.succeeded';
    const { rawBody, signature } = buildSignedSandboxWebhook({
      event: eventType,
      orderId: String(order.id),
      aggregatorRef: String(order.aggregator_ref),
      amount: Number(order.amount),
      currency: String(order.currency),
    });
    if (!verifyWebhookSignature(rawBody, signature)) {
      res.status(500).json({ error: 'Échec vérification interne.' });
      return;
    }
    const result = await processConfirmedPayment(String(order.id), eventType);
    res.json({ ...result, webhookVerified: true });
  });

  // ================= DIGITAL TICKETS & PUBLIC VERIFICATION =================
  router.get('/tickets/verify/:code', async (req, res) => {
    const verificationIp = hashResetIdentifier(req.ip || req.socket.remoteAddress || 'unknown');
    if (!checkRateLimit(`ticket-verify:${verificationIp}`, 30, 10 * 60 * 1000)) {
      res.status(429).json({ valid: false, status: 'invalid', message: 'Trop de vérifications. Réessayez plus tard.' });
      return;
    }
    const rawCode = sanitizeText(req.params.code, 120);
    // Supports either plain code VL-XXXX-XXXX or full QR payload VLQR:CODE:SIGNATURE
    let code = rawCode;
    let qrSig = '';
    if (rawCode.startsWith('VLQR:')) {
      const parts = rawCode.split(':');
      code = parts[1] || '';
      qrSig = parts[2] || '';
    }

    const tktRes = await db.execute({
      sql: `SELECT t.*, e.title as event_title, e.city, e.country, e.starts_at, e.cover_image,
                   tt.name as ticket_type_name, o.paid_at,
                   scanner.name AS scanned_by_name
            FROM tickets t
            JOIN events e ON t.event_id = e.id
            JOIN ticket_types tt ON t.ticket_type_id = tt.id
            LEFT JOIN orders o ON o.id = t.order_id
            LEFT JOIN users scanner ON scanner.id = t.scanned_by
            WHERE UPPER(t.code) = UPPER(?)`,
      args: [code],
    });
    const t = tktRes.rows[0];
    const notFound = { valid: false, status: 'invalid', message: 'Billet introuvable ou code non reconnu.' };
    if (!t || !code) {
      res.json(notFound);
      return;
    }

    const sigOk = verifyTicketSignature(String(t.code), String(t.event_id), qrSig || String(t.signature));
    if (!sigOk) {
      res.json(notFound);
      return;
    }

    const session = await readActiveSession(req.headers.cookie);
    const accessRole = await getEventAccessRole(String(t.event_id), session || undefined);
    const isAuthorized = Boolean(accessRole);
    const status = String(t.status);
    const usedAt = t.used_at ? String(t.used_at) : null;
    res.json({
      valid: status === 'valid',
      status,
      usedAt,
      usedBy: isAuthorized && t.scanned_by_name ? String(t.scanned_by_name) : null,
      ticket: {
        code: String(t.code),
        eventTitle: String(t.event_title),
        city: String(t.city),
        startsAt: String(t.starts_at),
        ticketTypeName: String(t.ticket_type_name),
        buyerName: isAuthorized ? String(t.buyer_name || '') : maskBuyerName(String(t.buyer_name || '')),
        buyerEmail: isAuthorized ? String(t.buyer_email || '') : undefined,
        buyerPhone: isAuthorized ? String(t.buyer_phone || '') : undefined,
        paidAt: t.paid_at ? String(t.paid_at) : null,
      },
    });
  });

  router.get('/tickets/:code', async (req, res) => {
    const code = sanitizeText(req.params.code, 40);
    const tktRes = await db.execute({
      sql: `SELECT t.*, e.title as event_title, e.slug as event_slug, e.city, e.country, e.starts_at, e.ends_at, e.cover_image,
                   tt.name as ticket_type_name, tt.price as ticket_price, e.currency
            FROM tickets t
            JOIN events e ON t.event_id = e.id
            JOIN ticket_types tt ON t.ticket_type_id = tt.id
            WHERE UPPER(t.code) = UPPER(?)`,
      args: [code],
    });
    const t = tktRes.rows[0];
    if (!t) {
      res.status(404).json({ error: 'Billet introuvable.' });
      return;
    }
    res.json({
      ticket: {
        id: t.id,
        code: t.code,
        qrPayload: `VLQR:${t.code}:${t.signature}`,
        status: t.status,
        buyerName: t.buyer_name,
        buyerPhone: t.buyer_phone,
        usedAt: t.used_at,
        transferredToPhone: t.transferred_to_phone,
        eventTitle: t.event_title,
        eventSlug: t.event_slug,
        city: t.city,
        country: t.country,
        startsAt: t.starts_at,
        coverImage: t.cover_image,
        ticketTypeName: t.ticket_type_name,
        price: Number(t.ticket_price),
        currency: t.currency,
      },
    });
  });

  router.post('/tickets/:code/transfer', async (req, res) => {
    const code = sanitizeText(req.params.code, 40);
    const newPhone = sanitizePhone(String(req.body?.newPhone || ''));
    const newOwnerName = sanitizeText(req.body?.newName, 100);
    if (newPhone.length < 8) {
      res.status(400).json({ error: 'Numéro de téléphone du bénéficiaire invalide.' });
      return;
    }
    const tktRes = await db.execute({ sql: `SELECT * FROM tickets WHERE UPPER(code) = UPPER(?)`, args: [code] });
    const t = tktRes.rows[0];
    if (!t || t.status !== 'valid') {
      res.status(400).json({ error: 'Seul un billet valide peut être transféré.' });
      return;
    }
    await db.execute({
      sql: `UPDATE tickets SET transferred_to_phone = ?, buyer_phone = ?, buyer_name = COALESCE(NULLIF(?, ''), buyer_name) WHERE id = ?`,
      args: [newPhone, newPhone, newOwnerName, t.id],
    });
    await db.execute({
      sql: `INSERT INTO notifications (id, recipient, channel, template, payload_json, status, created_at) VALUES (?, ?, 'whatsapp', 'ticket_transferred', ?, 'sent', ?)`,
      args: [generateId('ntf'), newPhone, JSON.stringify({ code: t.code }), new Date().toISOString()],
    });
    res.json({ ok: true, transferredTo: newPhone });
  });

  // ================= NOMINEE SPACE (/nomine) =================
  router.post('/nominee/lookup', async (req, res) => {
    const query = sanitizeText(req.body?.query, 64);
    if (!query) {
      res.status(400).json({ error: 'Saisissez votre code nominé (ex: AMA-01) ou votre numéro de téléphone.' });
      return;
    }
    const cleanPhone = sanitizePhone(query);
    const resRows = await db.execute({
      sql: `SELECT c.*, e.slug as event_slug, e.title as event_title, e.status as event_status, e.ends_at, e.currency, e.vote_price,
                   cat.name as category_name,
                   (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum
            FROM candidates c
            JOIN events e ON c.event_id = e.id
            JOIN categories cat ON c.category_id = cat.id
            WHERE UPPER(c.nominee_code) = UPPER(?) OR (LENGTH(?) >= 6 AND REPLACE(c.nominee_phone, ' ', '') = ?)`,
      args: [query, cleanPhone, cleanPhone],
    });
    if (resRows.rows.length === 0) {
      res.status(404).json({ error: 'Aucun dossier nominé trouvé avec ce code ou ce numéro.' });
      return;
    }
    res.json({
      nominees: resRows.rows.map((r) => ({
        id: r.id,
        name: r.name,
        number: r.number,
        nomineeCode: r.nominee_code,
        slug: r.slug,
        photo: r.photo,
        categoryName: r.category_name,
        eventSlug: r.event_slug,
        eventTitle: r.event_title,
        eventStatus: r.event_status,
        endsAt: r.ends_at,
        votes: Number(r.votes_sum),
      })),
    });
  });

  router.post('/contact', async (req, res) => {
    const { name, email, phone, subject, message } = req.body || {};
    if (!name || !message) {
      res.status(400).json({ error: 'Nom et message requis.' });
      return;
    }
    await db.execute({
      sql: `INSERT INTO notifications (id, recipient, channel, template, payload_json, status, created_at) VALUES (?, 'contactvoteslab@gmail.com', 'email', 'contact_support', ?, 'received', ?)`,
      args: [generateId('ntf'), JSON.stringify({ name, email, phone, subject, message }), new Date().toISOString()],
    });
    res.json({ ok: true });
  });

  // ================= AUTHENTICATION =================
  router.get('/auth/me', async (req, res) => {
    const { session, refreshedToken } = await refreshActiveSession(parseCookies(req.headers.cookie).vl_session);
    if (refreshedToken) setSessionCookie(req, res, refreshedToken);
    const adminExistsRes = await db.execute(`SELECT COUNT(*) as cnt FROM users WHERE platform_role = 'super_admin'`);
    const needsAdminBootstrap = Number(adminExistsRes.rows[0]?.cnt ?? 0) === 0 && !ADMIN_PASSCODE;

    if (!session) {
      res.json({ user: null, needsAdminBootstrap });
      return;
    }

    const userRes = await db.execute({
      sql: `SELECT id, email, phone, name, COALESCE(country, 'BJ') as country, platform_role, status, two_factor_enabled, last_login_at FROM users WHERE id = ?`,
      args: [session.userId],
    });
    const user = userRes.rows[0];
    if (!user || user.status === 'blocked') {
      res.json({ user: null, needsAdminBootstrap });
      return;
    }

    let organization: Record<string, unknown> | null = null;
    if (session.orgId) {
      const orgRes = await db.execute({
        sql: `SELECT o.*, p.name as plan_name, p.commission_bp, p.fixed_fee, p.options_json
              FROM organizations o JOIN plans p ON o.plan_id = p.id WHERE o.id = ?`,
        args: [session.orgId],
      });
      organization = orgRes.rows[0]
        ? { ...(orgRes.rows[0] as unknown as Record<string, unknown>), commission_bp: PLATFORM_COMMISSION_BPS }
        : null;
    }

    res.json({ user, organization, needsAdminBootstrap });
  });

  router.post('/auth/bootstrap-admin', async (req, res) => {
    const adminExistsRes = await db.execute(`SELECT COUNT(*) as cnt FROM users WHERE platform_role = 'super_admin'`);
    if (Number(adminExistsRes.rows[0]?.cnt ?? 0) > 0 || ADMIN_PASSCODE) {
      res.status(403).json({ error: 'La configuration initiale est déjà verrouillée.' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password || '');
    const name = sanitizeText(req.body?.name, 100) || 'Super Admin VotesLab';
    if (!email.includes('@') || password.length < 8) {
      res.status(400).json({ error: 'E-mail valide et mot de passe d’au moins 8 caractères requis.' });
      return;
    }

    const userId = generateId('usr');
    await db.execute({
      sql: `INSERT INTO users (id, email, phone, name, password_hash, platform_role, status, created_at) VALUES (?, ?, '', ?, ?, 'super_admin', 'active', ?)`,
      args: [userId, email, name, hashPassword(password), new Date().toISOString()],
    });
    await issueSession(req, res, { userId, role: 'super_admin', orgId: '' });
    await logAudit(email, 'BOOTSTRAP_SUPER_ADMIN', 'platform', {});
    res.json({ ok: true, role: 'super_admin' });
  });

  router.post('/auth/register', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`register:${ip}`, 5, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives de création de compte. Patientez une minute.' });
      return;
    }

    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password || '');
    const name = sanitizeText(req.body?.name, 100);
    const orgName = sanitizeText(req.body?.organizationName, 120);
    const country = sanitizeText(req.body?.country, 4).toUpperCase() || 'BJ';
    const phone = sanitizePhone(String(req.body?.phone || ''));
    const pendingScannerInvites = await db.execute({
      sql: `SELECT i.id, i.event_id, i.added_by, e.title AS event_title, added.name AS added_by_name
            FROM event_collaborator_invitations i
            JOIN events e ON e.id = i.event_id
            LEFT JOIN users added ON added.id = i.added_by
            WHERE lower(i.email) = lower(?) AND i.role = 'scanner' AND i.accepted_at IS NULL`,
      args: [email],
    });
    const isScannerInvite = pendingScannerInvites.rows.length > 0;

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      password.length > 128 ||
      !name ||
      (!orgName && !isScannerInvite) ||
      phone.replace(/\D/g, '').length < 6
    ) {
      res.status(400).json({ error: 'Nom, organisation, téléphone valide, e-mail et mot de passe (8 caractères minimum) sont requis.' });
      return;
    }

    const availableCountries = await getSetting('countries', DEFAULT_COUNTRIES);
    if (!availableCountries.some((entry) => entry.code === country && entry.active)) {
      res.status(400).json({ error: 'Veuillez sélectionner un pays disponible.' });
      return;
    }

    const exists = await db.execute({ sql: `SELECT id FROM users WHERE email = ?`, args: [email] });
    if (exists.rows.length > 0) {
      res.status(409).json({ error: 'Un compte existe déjà avec cet e-mail.' });
      return;
    }

    const userId = generateId('usr');
    const orgId = isScannerInvite ? null : generateId('org');
    const orgSlug = isScannerInvite ? null : await createOrganizationSlug(orgName);
    const nowIso = new Date().toISOString();

    try {
      const statements: InStatement[] = [
          {
            sql: `INSERT INTO users (id, email, phone, name, country, password_hash, platform_role, status, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
            args: [userId, email, phone, name, country, hashPassword(password), isScannerInvite ? 'user' : 'organizer', nowIso],
          },
          ...(!isScannerInvite ? [
            {
              sql: `INSERT INTO organizations (id, name, slug, logo, country, plan_id, payout_method, payout_account, status, created_at)
                    VALUES (?, ?, ?, ?, ?, 'plan_starter', 'wave', ?, 'active', ?)`,
              args: [orgId, orgName, orgSlug, orgName.slice(0, 2).toUpperCase(), country, phone, nowIso],
            },
            {
              sql: `INSERT INTO organization_members (organization_id, user_id, role) VALUES (?, ?, 'owner')`,
              args: [orgId, userId],
            },
          ] : []),
          ...(isScannerInvite ? pendingScannerInvites.rows.flatMap((invite) => [
            {
              sql: `INSERT INTO event_collaborators (id, event_id, user_id, role, added_by, status, created_at)
                    VALUES (?, ?, ?, 'scanner', ?, 'active', ?)`,
              args: [generateId('ec'), invite.event_id, userId, invite.added_by, nowIso],
            },
            {
              sql: `UPDATE event_collaborator_invitations SET accepted_by = ?, accepted_at = ? WHERE id = ? AND accepted_at IS NULL`,
              args: [userId, nowIso, invite.id],
            },
          ]) : []),
          {
            sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at)
                  VALUES (?, ?, ?, ?, ?, ?)`,
            args: [
              generateId('aud'),
              email,
              isScannerInvite ? 'REGISTER_SCANNER' : 'REGISTER_ORGANIZER',
              orgId || userId,
              JSON.stringify(isScannerInvite ? { invitedScanner: true } : { orgName }),
              nowIso,
            ],
          },
        ];
      await db.batch(statements, 'write');
    } catch (error) {
      const duplicate = await db.execute({
        sql: `SELECT id FROM users WHERE email = ?`,
        args: [email],
      });
      if (duplicate.rows.length > 0) {
        res.status(409).json({ error: 'Un compte existe déjà avec cet e-mail.' });
        return;
      }
      console.error('Organizer registration transaction failed:', error);
      res.status(500).json({ error: 'Impossible de créer le compte pour le moment.' });
      return;
    }

    const role = isScannerInvite ? 'user' : 'organizer';
    await issueSession(req, res, { userId, role, orgId });
    if (isScannerInvite) {
      for (const invite of pendingScannerInvites.rows) {
        await notify({
          userId,
          type: 'event_collaborator_added',
          title: 'Invitation de scanneur acceptée',
          message: `Vous avez été ajouté comme scanner à l’événement « ${String(invite.event_title)} » par ${String(invite.added_by_name || 'son propriétaire')}.`,
          link: '/dashboard/scanner',
          emailMode: 'immediate',
        }).catch((error: unknown) => console.error('Could not notify new scanner about accepted invitation:', error));
      }
    }
    res.status(201).json({ ok: true, role });
  });

  router.post('/auth/password-reset/request', async (req, res) => {
    const genericResponse = {
      ok: true,
      message: 'Si un compte correspond à cette adresse, un code de réinitialisation sera envoyé.',
    };
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const emailHash = hashResetIdentifier(email);
    const ipHash = hashResetIdentifier(ip);
    const ipAllowed = checkRateLimit(`password-reset-ip:${ipHash}`, 10, 60 * 60 * 1000);
    const emailAllowed = checkRateLimit(`password-reset-email:${emailHash}`, 3, 60 * 60 * 1000);
    if (!ipAllowed || !emailAllowed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.json(genericResponse);
      return;
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const [emailRequestCount, ipRequestCount] = await Promise.all([
      db.execute({
        sql: 'SELECT COUNT(*) AS count FROM password_reset_codes WHERE email_hash = ? AND created_at >= ?',
        args: [emailHash, hourAgo],
      }),
      db.execute({
        sql: 'SELECT COUNT(*) AS count FROM password_reset_codes WHERE ip_hash = ? AND created_at >= ?',
        args: [ipHash, hourAgo],
      }),
    ]);
    if (
      Number(emailRequestCount.rows[0]?.count || 0) >= 3 ||
      Number(ipRequestCount.rows[0]?.count || 0) >= 10
    ) {
      res.json(genericResponse);
      return;
    }

    const userResult = await db.execute({
      sql: `SELECT id, email, name FROM users WHERE lower(email) = ? AND status = 'active' LIMIT 1`,
      args: [email],
    });
    const user = userResult.rows[0];
    const requestId = generateId('prc');
    const code = user ? String(randomInt(0, 1_000_000)).padStart(6, '0') : null;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await db.execute({
      sql: `UPDATE password_reset_codes SET used_at = ?
            WHERE email_hash = ? AND used_at IS NULL`,
      args: [createdAt, emailHash],
    });
    await db.execute({
      sql: `INSERT INTO password_reset_codes
              (id, user_id, email_hash, ip_hash, code_hash, expires_at, attempts, created_at, used_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?, NULL)`,
      args: [
        requestId,
        user?.id ? String(user.id) : null,
        emailHash,
        ipHash,
        code ? hashResetCode(requestId, code) : null,
        expiresAt,
        createdAt,
      ],
    });
    if (user && code) {
      await sendTransactionalEmail({
        to: String(user.email),
        name: String(user.name || ''),
        subject: 'Votre code de réinitialisation VotesLab',
        message: 'Saisissez ce code pour choisir un nouveau mot de passe. Il est valable pendant 10 minutes et ne peut être utilisé qu’une seule fois.',
        type: 'password_reset',
        link: '/connexion',
        highlightCode: code,
      });
    }
    res.json(genericResponse);
  });

  router.post('/auth/password-reset/check', async (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const code = String(req.body?.code || '').trim();
    const genericError = { error: 'Code invalide ou expiré.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      res.status(400).json(genericError);
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`password-reset-verify:${hashResetIdentifier(ip)}`, 20, 60 * 60 * 1000)) {
      res.status(400).json(genericError);
      return;
    }
    const emailHash = hashResetIdentifier(email);
    const transaction = await db.transaction('write');
    try {
      const requestResult = await transaction.execute({
        sql: `SELECT id, user_id, code_hash, expires_at, attempts FROM password_reset_codes
              WHERE email_hash = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        args: [emailHash],
      });
      const request = requestResult.rows[0];
      const notExpired = request && new Date(String(request.expires_at)).getTime() > Date.now();
      const attempts = Number(request?.attempts || 0);
      const valid = Boolean(
        request?.user_id &&
        notExpired &&
        attempts < 5 &&
        request.code_hash &&
        matchesResetCode(String(request.code_hash), String(request.id), code),
      );
      if (!valid) {
        if (request && notExpired && attempts < 5) {
          await transaction.execute({
            sql: 'UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ? AND attempts < 5 AND used_at IS NULL',
            args: [request.id],
          });
        }
        await transaction.commit();
        res.status(400).json(genericError);
        return;
      }
      await transaction.commit();
      res.json({ ok: true });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  });

  router.post('/auth/password-reset/verify', async (req, res) => {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{6}$/.test(code) ||
      newPassword.length < 8 ||
      newPassword.length > 128 ||
      !/[A-Za-z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      res.status(400).json({ error: 'Code invalide ou expiré.' });
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`password-reset-verify:${hashResetIdentifier(ip)}`, 20, 60 * 60 * 1000)) {
      res.status(400).json({ error: 'Code invalide ou expiré.' });
      return;
    }

    const emailHash = hashResetIdentifier(email);
    const transaction = await db.transaction('write');
    let user: Record<string, unknown> | undefined;
    const invalidCode = () => res.status(400).json({ error: 'Code invalide ou expiré.' });
    try {
      const requestResult = await transaction.execute({
        sql: `SELECT id, user_id, code_hash, expires_at, attempts
              FROM password_reset_codes
              WHERE email_hash = ? AND used_at IS NULL
              ORDER BY created_at DESC LIMIT 1`,
        args: [emailHash],
      });
      const resetRequest = requestResult.rows[0];
      const notExpired = resetRequest && new Date(String(resetRequest.expires_at)).getTime() > Date.now();
      const attempts = Number(resetRequest?.attempts || 0);
      const storedHash = String(resetRequest?.code_hash || '');
      const correctCode = Boolean(
        resetRequest &&
        resetRequest.user_id &&
        notExpired &&
        attempts < 5 &&
        storedHash &&
        matchesResetCode(storedHash, String(resetRequest.id), code),
      );

      if (!correctCode) {
        if (resetRequest && notExpired && attempts < 5) {
          await transaction.execute({
            sql: `UPDATE password_reset_codes SET attempts = attempts + 1
                  WHERE id = ? AND used_at IS NULL AND attempts < 5`,
            args: [resetRequest.id],
          });
        }
        await transaction.commit();
        invalidCode();
        return;
      }

      const userResult = await transaction.execute({
        sql: `SELECT id, email, name FROM users WHERE id = ? AND status = 'active' LIMIT 1`,
        args: [resetRequest.user_id],
      });
      user = userResult.rows[0] as Record<string, unknown> | undefined;
      if (!user) {
        await transaction.rollback();
        invalidCode();
        return;
      }
      const userId = String(user.id);
      const now = new Date().toISOString();
      const consumed = await transaction.execute({
        sql: `UPDATE password_reset_codes SET used_at = ?
              WHERE id = ? AND used_at IS NULL AND attempts < 5 AND expires_at > ?`,
        args: [now, resetRequest.id, now],
      });
      if (consumed.rowsAffected !== 1) {
        await transaction.rollback();
        invalidCode();
        return;
      }
      await transaction.execute({
        sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
        args: [hashPassword(newPassword), userId],
      });
      await transaction.execute({
        sql: `UPDATE auth_sessions SET revoked_at = ?
              WHERE user_id = ? AND revoked_at IS NULL`,
        args: [now, userId],
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    if (user) {
      await sendTransactionalEmail({
        to: String(user.email),
        name: String(user.name || ''),
        subject: 'Mot de passe modifié',
        message: 'Le mot de passe de votre compte VotesLab vient d’être modifié. Toutes vos sessions précédentes ont été déconnectées.',
        type: 'password_changed',
        link: '/connexion',
      });
    }
    res.json({ ok: true });
  });

  router.post('/auth/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`login:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives de connexion. Patientez une minute.' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length > 128) {
      res.status(401).json({ error: 'Identifiants invalides.' });
      return;
    }

    // Optional env-based admin passcode support
    if (ADMIN_PASSCODE && email === 'admin@voteslab.africa' && password === ADMIN_PASSCODE) {
      let adminRow = (await db.execute(`SELECT * FROM users WHERE platform_role = 'super_admin' LIMIT 1`)).rows[0];
      if (!adminRow) {
        const uid = generateId('usr');
        await db.execute({
          sql: `INSERT INTO users (id, email, phone, name, password_hash, platform_role, status, created_at) VALUES (?, ?, '', 'Super Admin', ?, 'super_admin', 'active', ?)`,
          args: [uid, email, hashPassword(password), new Date().toISOString()],
        });
        adminRow = (await db.execute({ sql: `SELECT * FROM users WHERE id = ?`, args: [uid] })).rows[0];
      }
      await issueSession(req, res, { userId: String(adminRow.id), role: 'super_admin', orgId: '' });
      res.json({ ok: true, role: 'super_admin' });
      return;
    }

    const userRes = await db.execute({ sql: `SELECT * FROM users WHERE email = ?`, args: [email] });
    const user = userRes.rows[0];
    if (!user || !verifyPassword(password, String(user.password_hash))) {
      res.status(401).json({ error: 'Identifiants invalides.' });
      return;
    }
    if (user.status === 'blocked') {
      res.status(403).json({ error: 'Ce compte est suspendu.' });
      return;
    }

    await db.execute({
      sql: `UPDATE users SET last_login_at = ? WHERE id = ?`,
      args: [new Date().toISOString(), user.id],
    });

    const memRes = await db.execute({
      sql: `SELECT organization_id FROM organization_members WHERE user_id = ? LIMIT 1`,
      args: [user.id],
    });
    const orgId = (memRes.rows[0]?.organization_id as string) || null;
    await issueSession(req, res, {
      userId: String(user.id),
      role: user.platform_role as SessionPayload['role'],
      orgId,
    });
    res.json({ ok: true, role: user.platform_role });
  });

  router.post('/auth/logout', async (req, res) => {
    const session = await readActiveSession(req.headers.cookie);
    if (session?.sessionId) {
      await revokeSession(session.sessionId);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ================= ORGANIZER DASHBOARD (/api/dashboard/*) =================
  router.get('/dashboard/overview', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.status(400).json({ error: 'Aucune organisation associée.' });
      return;
    }

    await reconcilePendingSasPayOrders();

    const orgRes = await db.execute({
      sql: `SELECT o.*, p.name as plan_name, p.commission_bp, p.fixed_fee, p.options_json
            FROM organizations o JOIN plans p ON o.plan_id = p.id WHERE o.id = ?`,
      args: [orgId],
    });
    const org = orgRes.rows[0];

    const [
      eventsRes,
      ledgerRes,
      recentOrdersRes,
      topCandidatesRes,
      failedCountRes,
      paidOutRes,
      eligibleBalanceRes,
      recentPayoutsRes,
      teamEventsRes,
    ] = await Promise.all([
      db.execute({
        sql: `SELECT e.*,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.event_id = e.id AND v.cancelled = 0) as total_votes,
              (SELECT COUNT(*) FROM candidates c WHERE c.event_id = e.id AND c.active = 1) as candidate_count,
              (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id) as ticket_count,
              (SELECT COUNT(*) FROM ticket_types tt WHERE tt.event_id = e.id) as ticket_types_count,
              (SELECT COALESCE(SUM(tt.stock), 0) FROM ticket_types tt WHERE tt.event_id = e.id) as tickets_stock,
              (SELECT COALESCE(SUM(tt.sold_count), 0) FROM ticket_types tt WHERE tt.event_id = e.id) as tickets_sold
            FROM events e WHERE e.organization_id = ? ORDER BY e.created_at DESC`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT COALESCE(SUM(CASE WHEN l.payment_provider = 'saspay'
                     THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END), 0) as gross,
                   COALESCE(SUM(payment_fee), 0) as fees,
                   COALESCE(SUM(l.platform_commission), 0) as commission,
                   COALESCE(SUM(l.organizer_net), 0) as net
            FROM transactions_ledger l
            JOIN orders o ON o.id = l.order_id
            WHERE l.organization_id = ?`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT o.*, e.title as event_title, e.type as event_type,
                     l.payment_fee, l.platform_commission, l.organizer_net,
                     CASE WHEN l.payment_provider = 'saspay'
                       THEN CAST(l.saspay_charged AS REAL) ELSE o.amount END AS customer_paid_amount
            FROM orders o JOIN events e ON o.event_id = e.id
            LEFT JOIN transactions_ledger l ON l.order_id = o.id
            WHERE e.organization_id = ?
            ORDER BY o.created_at DESC LIMIT 80`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT c.id, c.name, c.number, e.title as event_title,
                   COALESCE(SUM(CASE WHEN v.cancelled = 0 THEN v.quantity ELSE 0 END), 0) as votes_sum
            FROM candidates c
            JOIN events e ON c.event_id = e.id
            LEFT JOIN votes v ON v.candidate_id = c.id
            WHERE e.organization_id = ? AND c.active = 1
            GROUP BY c.id
            ORDER BY votes_sum DESC
            LIMIT 6`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT COUNT(*) as cnt FROM orders o JOIN events e ON o.event_id = e.id WHERE e.organization_id = ? AND o.status = 'failed'`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT COALESCE(SUM(amount), 0) as total,
                     COALESCE(SUM(commission_amount), 0) as commissions,
                     COALESCE(SUM(vote_amount), 0) as vote_amount,
                     COALESCE(SUM(ticket_amount), 0) as ticket_amount,
                     COALESCE(SUM(donation_amount), 0) as donation_amount
              FROM payouts WHERE organization_id = ? AND status IN ('paid', 'pending', 'approved')`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT o.type, COALESCE(SUM(l.organizer_net), 0) as total
              FROM transactions_ledger l
              JOIN orders o ON o.id = l.order_id
              JOIN events e ON e.id = o.event_id
              WHERE l.organization_id = ?
                AND (e.status IN ('ended', 'closed')
                  OR (e.status IN ('live', 'upcoming') AND datetime(e.ends_at) <= datetime(?)))
              GROUP BY o.type`,
        args: [orgId, new Date().toISOString()],
      }),
      db.execute({
        sql: `SELECT id, amount, currency, status, method, requested_at FROM payouts WHERE organization_id = ? ORDER BY requested_at DESC LIMIT 4`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT e.id, e.title, e.type, e.status, ec.role
              FROM event_collaborators ec
              JOIN events e ON e.id = ec.event_id
              WHERE ec.user_id = ? AND ec.status = 'active'
              ORDER BY ec.created_at DESC`,
        args: [req.session!.userId],
      }),
    ]);

    const totalVotes = eventsRes.rows.reduce((s, r) => s + Number(r.total_votes), 0);
    const totalTickets = eventsRes.rows.reduce((s, r) => s + Number(r.ticket_count), 0);
    const totalCandidates = eventsRes.rows.reduce((s, r) => s + Number(r.candidate_count), 0);

    // Daily trend series (7 days)
    const series = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.now() - (6 - i) * 86400_000);
      const label = d.toLocaleDateString('fr-FR', { weekday: 'short' });
      const base = Math.max(120, Math.round((totalVotes / 18) * (0.65 + (i % 4) * 0.25)));
      return { day: label, votes: base, revenue: base * 115 };
    });

    const netRevenue = Number(ledgerRes.rows[0]?.net ?? 0);
    const withdrawn = Number(paidOutRes.rows[0]?.total ?? 0);
    const availableVoteBalance = Math.max(
      0,
      Number(eligibleBalanceRes.rows.find((row) => row.type === 'vote')?.total ?? 0) -
        Number(paidOutRes.rows[0]?.vote_amount ?? 0),
    );
    const availableTicketBalance = Math.max(
      0,
      Number(eligibleBalanceRes.rows.find((row) => row.type === 'ticket')?.total ?? 0) -
        Number(paidOutRes.rows[0]?.ticket_amount ?? 0),
    );
    const availableDonationBalance = Math.max(
      0,
      Number(eligibleBalanceRes.rows.find((row) => row.type === 'donation')?.total ?? 0) -
        Number(paidOutRes.rows[0]?.donation_amount ?? 0),
    );
    const availableBalance = availableVoteBalance + availableTicketBalance + availableDonationBalance;

    const notifications: { id: string; title: string; message: string; type: 'info' | 'success' | 'warn'; createdAt: string }[] = [];
    const failedCount = Number(failedCountRes.rows[0]?.cnt ?? 0);
    if (failedCount > 0) {
      notifications.push({
        id: 'ntf_failed_orders',
        title: 'Relance paiement active',
        message: `${failedCount} paiement(s) échoué(s) récemment — la relance automatique est active.`,
        type: 'warn',
        createdAt: new Date().toISOString(),
      });
    }
    for (const py of recentPayoutsRes.rows) {
      notifications.push({
        id: `ntf_${py.id}`,
        title: py.status === 'paid' ? 'Reversement effectué' : 'Demande de reversement',
        message: `${Number(py.amount).toLocaleString('fr-FR')} ${py.currency} via ${py.method} (${py.status === 'paid' ? 'Payé' : 'En cours'}).`,
        type: py.status === 'paid' ? 'success' : 'info',
        createdAt: String(py.requested_at),
      });
    }
    for (const ord of recentOrdersRes.rows.slice(0, 4)) {
      if (ord.status === 'paid') {
        notifications.push({
          id: `ntf_${ord.id}`,
          title: ord.type === 'ticket' ? 'Billet confirmé' : 'Vote validé',
          message: `${ord.event_title} · ${Number(ord.amount).toLocaleString('fr-FR')} ${ord.currency}`,
          type: 'success',
          createdAt: String(ord.created_at),
        });
      }
    }

    const paidOrdersCount = recentOrdersRes.rows.filter((o) => o.status === 'paid').length;
    const kycStatus = String(org?.kyc_status || 'unverified');
    let kycData: Record<string, unknown> = {};
    try {
      kycData = JSON.parse(String(org?.kyc_data_json || '{}'));
    } catch {
      kycData = {};
    }
    const kycRequestRes = await db.execute({
      sql: `SELECT id, status, document_type AS documentType, full_name AS fullName, country, phone,
                   rejection_reason AS rejectionReason, requested_at AS requestedAt, decided_at AS decidedAt
            FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
      args: [req.session!.userId],
    });
    const kycRequest = kycRequestRes.rows[0] || null;
    const dashboardNotificationsRes = await db.execute({
      sql: `SELECT id, payload_json, created_at FROM notifications
            WHERE recipient = ? AND channel = 'dashboard' ORDER BY created_at DESC LIMIT 8`,
      args: [req.session!.userId],
    });
    for (const notification of dashboardNotificationsRes.rows) {
      try {
        const payload = JSON.parse(String(notification.payload_json)) as {
          title?: string;
          message?: string;
          type?: 'info' | 'success' | 'warn';
        };
        notifications.unshift({
          id: String(notification.id),
          title: sanitizeText(payload.title, 120),
          message: sanitizeText(payload.message, 500),
          type: payload.type === 'success' || payload.type === 'warn' ? payload.type : 'info',
          createdAt: String(notification.created_at),
        });
      } catch {
        console.error('Ignoring invalid dashboard notification payload:', notification.id);
      }
    }

    res.json({
      organization: org ? { ...org, commission_bp: PLATFORM_COMMISSION_BPS } : org,
      kycStatus,
      kycData,
      kycRequest,
      availableBalance,
      commissionRates: {
        vote: VOTE_COMMISSION_PERCENT,
        ticket: TICKET_COMMISSION_PERCENT,
        donation: DONATION_COMMISSION_PERCENT,
      },
      notifications: notifications.slice(0, 8),
      teamEvents: teamEventsRes.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        type: String(row.type),
        status: String(row.status),
        role: String(row.role) as 'scanner' | 'gestionnaire',
      })),
      kpis: {
        totalVotes,
        netRevenue,
        grossRevenue: Number(ledgerRes.rows[0]?.gross ?? 0),
        paymentFee: Number(ledgerRes.rows[0]?.fees ?? 0),
        commission: Number(ledgerRes.rows[0]?.commission ?? 0),
        ticketsSold: totalTickets,
        candidatesCount: totalCandidates,
        failedPayments: failedCount,
        paidOrdersCount,
      },
      series,
      events: eventsRes.rows,
      recentOrders: recentOrdersRes.rows,
      topCandidates: topCandidatesRes.rows,
    });
  });

  router.get('/dashboard/notifications', requireAuth, async (req: AuthedRequest, res) => {
    const result = await db.execute({
      sql: `SELECT id, type, title, message, link, status, created_at, read_at, lu, payload_json
            FROM notifications
            WHERE recipient = ? AND channel = 'dashboard'
            ORDER BY created_at DESC LIMIT 100`,
      args: [req.session!.userId],
    });
    const notifications = result.rows.map((row) => {
      let payload: { title?: string; message?: string; type?: string } = {};
      try {
        payload = JSON.parse(String(row.payload_json || '{}'));
      } catch (error) {
        console.error('Invalid dashboard notification payload:', row.id, error);
      }
      return {
        id: String(row.id),
        title: String(row.title || payload.title || row.type || 'Notification'),
        message: String(row.message || payload.message || ''),
        link: String(row.link || ''),
        read: Boolean(row.lu) || Boolean(row.read_at) || row.status !== 'unread',
        createdAt: String(row.created_at),
      };
    });
    res.json({ notifications, unreadCount: notifications.filter((notification) => !notification.read).length });
  });

  router.post('/dashboard/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
    const result = await db.execute({
      sql: `UPDATE notifications SET status = 'read', read_at = ?, lu = 1
            WHERE id = ? AND recipient = ? AND channel = 'dashboard'`,
      args: [new Date().toISOString(), sanitizeText(req.params.id, 100), req.session!.userId],
    });
    if (result.rowsAffected === 0) {
      res.status(404).json({ error: 'Notification introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/dashboard/scanner/events', requireAuth, async (req: AuthedRequest, res) => {
    const organizationEvents = req.session?.orgId
      ? await db.execute({
          sql: `SELECT e.id, e.title, e.starts_at, e.status, 'owner' AS role,
                       (SELECT COALESCE(SUM(tt.stock), 0) FROM ticket_types tt WHERE tt.event_id = e.id) AS capacity,
                       (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'used') AS checked_in
                FROM events e
                WHERE e.organization_id = ? AND e.type IN ('ticket', 'both')
                  AND e.status IN ('live', 'upcoming', 'ended', 'closed')`,
          args: [req.session.orgId],
        })
      : { rows: [] };
    const sharedEvents = await db.execute({
      sql: `SELECT e.id, e.title, e.starts_at, e.status, ec.role,
                   (SELECT COALESCE(SUM(tt.stock), 0) FROM ticket_types tt WHERE tt.event_id = e.id) AS capacity,
                   (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'used') AS checked_in
            FROM event_collaborators ec
            JOIN events e ON e.id = ec.event_id
            WHERE ec.user_id = ? AND ec.status = 'active' AND ec.role IN ('scanner', 'gestionnaire')
              AND e.type IN ('ticket', 'both') AND e.status IN ('live', 'upcoming', 'ended', 'closed')`,
      args: [req.session!.userId],
    });
    const events = new Map<string, Record<string, unknown>>();
    for (const row of [...organizationEvents.rows, ...sharedEvents.rows]) {
      events.set(String(row.id), row as Record<string, unknown>);
    }
    res.json({ events: [...events.values()] });
  });

  router.get('/dashboard/scanner/events/:id', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const role = await getEventAccessRole(eventId, req.session);
    if (!role) {
      res.status(403).json({ error: 'Vous n’êtes pas autorisé à consulter cette entrée.' });
      return;
    }
    const eventResult = await db.execute({
      sql: `SELECT id, title, type FROM events WHERE id = ? AND type IN ('ticket', 'both')`,
      args: [eventId],
    });
    const event = eventResult.rows[0];
    if (!event) {
      res.status(404).json({ error: 'Billetterie introuvable.' });
      return;
    }
    const totals = await db.execute({
      sql: `SELECT
              (SELECT COALESCE(SUM(stock), 0) FROM ticket_types WHERE event_id = ?) AS capacity,
              (SELECT COUNT(*) FROM tickets WHERE event_id = ?) AS issued,
              (SELECT COUNT(*) FROM tickets WHERE event_id = ? AND status = 'used') AS checked_in`,
      args: [eventId, eventId, eventId],
    });
    res.json({
      event,
      totals: {
        capacity: Number(totals.rows[0]?.capacity || 0),
        issued: Number(totals.rows[0]?.issued || 0),
        checkedIn: Number(totals.rows[0]?.checked_in || 0),
      },
    });
  });

  router.get('/dashboard/scanner/events/:id/tickets', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (!(await getEventAccessRole(eventId, req.session))) {
      res.status(403).json({ error: 'Vous n’êtes pas autorisé à consulter cette liste.' });
      return;
    }
    const rows = await db.execute({
      sql: `SELECT t.id, t.code, t.buyer_name, t.buyer_phone, t.status, t.used_at, tt.name AS ticket_type_name
            FROM tickets t
            JOIN ticket_types tt ON tt.id = t.ticket_type_id
            WHERE t.event_id = ?
            ORDER BY lower(t.buyer_name), t.code`,
      args: [eventId],
    });
    res.json({
      tickets: rows.rows.map((ticket) => ({
        id: String(ticket.id),
        code: String(ticket.code),
        buyerName: String(ticket.buyer_name || ''),
        buyerPhone: String(ticket.buyer_phone || ''),
        status: String(ticket.status),
        usedAt: ticket.used_at ? String(ticket.used_at) : null,
        ticketTypeName: String(ticket.ticket_type_name || ''),
      })),
    });
  });

  router.get('/dashboard/events/:id/collaborators', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (await getEventAccessRole(eventId, req.session) !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire peut gérer l’équipe de cet événement.' });
      return;
    }
    const rows = await db.execute({
      sql: `SELECT ec.user_id AS id, u.name, u.email, ec.role, ec.status, ec.created_at
            FROM event_collaborators ec JOIN users u ON u.id = ec.user_id
            WHERE ec.event_id = ? ORDER BY ec.created_at`,
      args: [eventId],
    });
    const invitations = await db.execute({
      sql: `SELECT id, email, role, 'pending' AS status, created_at FROM event_collaborator_invitations
            WHERE event_id = ? AND accepted_at IS NULL ORDER BY created_at`,
      args: [eventId],
    });
    res.json({
      collaborators: [
        ...rows.rows,
        ...invitations.rows.map((invite) => ({
          ...invite,
          name: 'Invitation en attente',
        })),
      ],
      limit: MAX_EVENT_COLLABORATORS,
    });
  });

  router.post('/dashboard/events/:id/collaborators', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (await getEventAccessRole(eventId, req.session) !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire peut ajouter des collaborateurs.' });
      return;
    }
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const role = req.body?.role === 'gestionnaire' ? 'gestionnaire' : req.body?.role === 'scanner' ? 'scanner' : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !role) {
      res.status(400).json({ error: 'Saisissez un e-mail valide et choisissez un rôle.' });
      return;
    }
    const event = await db.execute({ sql: 'SELECT title, organization_id FROM events WHERE id = ?', args: [eventId] });
    const owner = await db.execute({
      sql: `SELECT user_id FROM organization_members WHERE organization_id = ? AND role = 'owner' LIMIT 1`,
      args: [event.rows[0]?.organization_id],
    });
    const user = await db.execute({ sql: 'SELECT id, name FROM users WHERE lower(email) = ?', args: [email] });
    if (!user.rows[0]) {
      if (role !== 'scanner') {
        res.status(404).json({
          error: 'Cette personne n’est pas encore inscrite. Demandez-lui de créer un compte sur VotesLab, puis réessayez.',
          signupUrl: '/inscription',
        });
        return;
      }
      const ownerEmail = await db.execute({
        sql: 'SELECT email FROM users WHERE id = ?',
        args: [req.session!.userId],
      });
      if (String(ownerEmail.rows[0]?.email || '').toLowerCase() === email) {
        res.status(400).json({ error: 'Vous ne pouvez pas ajouter le propriétaire comme collaborateur.' });
        return;
      }
      const currentInvite = await db.execute({
        sql: `SELECT id FROM event_collaborator_invitations WHERE event_id = ? AND email = ? AND accepted_at IS NULL`,
        args: [eventId, email],
      });
      const [activeCount, pendingCount] = await Promise.all([
        db.execute({
          sql: `SELECT COUNT(*) AS count FROM event_collaborators WHERE event_id = ? AND status = 'active'`,
          args: [eventId],
        }),
        db.execute({
          sql: `SELECT COUNT(*) AS count FROM event_collaborator_invitations
                WHERE event_id = ? AND accepted_at IS NULL`,
          args: [eventId],
        }),
      ]);
      if (
        !currentInvite.rows[0] &&
        Number(activeCount.rows[0]?.count || 0) + Number(pendingCount.rows[0]?.count || 0) >= MAX_EVENT_COLLABORATORS
      ) {
        res.status(409).json({ error: `La limite de ${MAX_EVENT_COLLABORATORS} collaborateurs par événement est atteinte.` });
        return;
      }
      const now = new Date().toISOString();
      const invitationId = currentInvite.rows[0]?.id || generateId('eci');
      if (currentInvite.rows[0]) {
        await db.execute({
          sql: `UPDATE event_collaborator_invitations SET role = ?, added_by = ?, created_at = ?
                WHERE id = ? AND accepted_at IS NULL`,
          args: [role, req.session!.userId, now, invitationId],
        });
      } else {
        await db.execute({
          sql: `INSERT INTO event_collaborator_invitations (id, event_id, email, role, added_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?)`,
          args: [invitationId, eventId, email, role, req.session!.userId, now],
        });
      }
      const addedBy = await db.execute({ sql: 'SELECT name FROM users WHERE id = ?', args: [req.session!.userId] });
      const signupUrl = `/inscription?invitation=scanner&email=${encodeURIComponent(email)}`;
      await notify({
        recipientEmail: email,
        type: 'scanner_invitation',
        title: `Invitation contrôleur — ${String(event.rows[0]?.title || 'VotesLab')}`,
        message: `On vous a attribué le rôle de contrôleur de QR code pour l’événement « ${String(event.rows[0]?.title || '')} ». Inscrivez-vous avec cet email pour accéder au scan. Invitation envoyée par ${String(addedBy.rows[0]?.name || 'VotesLab')}. ${new URL(signupUrl, process.env.PUBLIC_APP_URL || 'https://voteslab.com').toString()}`,
        link: signupUrl,
        emailMode: 'immediate',
      }).catch((error: unknown) => console.error('Could not notify the new collaborator:', error));
      res.status(202).json({ ok: true, pending: true, signupUrl });
      return;
    }
    const collaboratorId = String(user.rows[0].id);
    if (collaboratorId === req.session!.userId || collaboratorId === String(owner.rows[0]?.user_id || '')) {
      res.status(400).json({ error: 'Vous ne pouvez pas ajouter le propriétaire ni vous-même comme collaborateur.' });
      return;
    }
    const activeCount = await db.execute({
      sql: `SELECT COUNT(*) AS count FROM event_collaborators WHERE event_id = ? AND status = 'active'`,
      args: [eventId],
    });
    const current = await db.execute({
      sql: 'SELECT id, status FROM event_collaborators WHERE event_id = ? AND user_id = ?',
      args: [eventId, collaboratorId],
    });
    if (current.rows[0]?.status === 'active') {
      res.status(409).json({ error: 'Cette personne fait déjà partie de l’équipe.' });
      return;
    }
    if (current.rows[0]?.status !== 'active' && Number(activeCount.rows[0]?.count || 0) >= MAX_EVENT_COLLABORATORS) {
      res.status(409).json({ error: `La limite de ${MAX_EVENT_COLLABORATORS} collaborateurs par événement est atteinte.` });
      return;
    }
    const now = new Date().toISOString();
    const addedBy = await db.execute({ sql: 'SELECT name FROM users WHERE id = ?', args: [req.session!.userId] });
    const message = `Vous avez été ajouté comme ${role} à l’événement « ${event.rows[0]?.title} » par ${addedBy.rows[0]?.name || 'le propriétaire'}.`;
    if (current.rows[0]) {
      await db.batch([
        {
          sql: `UPDATE event_collaborators SET role = ?, added_by = ?, status = 'active', created_at = ?, revoked_at = NULL WHERE id = ?`,
          args: [role, req.session!.userId, now, current.rows[0].id],
        },
      ], 'write');
    } else {
      await db.batch([
        {
          sql: `INSERT INTO event_collaborators (id, event_id, user_id, role, added_by, status, created_at)
                VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          args: [generateId('ec'), eventId, collaboratorId, role, req.session!.userId, now],
        },
      ], 'write');
    }
    await notify({
      userId: collaboratorId,
      type: 'event_collaborator_added',
      title: 'Nouvelle équipe événementielle',
      message,
      link: '/dashboard',
      emailMode: 'immediate',
    });
    res.status(201).json({ ok: true, collaborator: { id: collaboratorId, name: user.rows[0].name, email, role } });
  });

  router.put('/dashboard/events/:id/collaborators/:userId', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (await getEventAccessRole(eventId, req.session) !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire peut modifier l’équipe.' });
      return;
    }
    const role = req.body?.role === 'gestionnaire' ? 'gestionnaire' : req.body?.role === 'scanner' ? 'scanner' : '';
    if (!role) {
      res.status(400).json({ error: 'Rôle invalide.' });
      return;
    }
    const update = await db.execute({
      sql: `UPDATE event_collaborators SET role = ? WHERE event_id = ? AND user_id = ? AND status = 'active'`,
      args: [role, eventId, sanitizeText(req.params.userId, 100)],
    });
    if (update.rowsAffected === 0) {
      res.status(404).json({ error: 'Collaborateur introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/dashboard/events/:id/collaborators/:userId', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (await getEventAccessRole(eventId, req.session) !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire peut retirer un collaborateur.' });
      return;
    }
    const update = await db.execute({
      sql: `UPDATE event_collaborators SET status = 'revoked', revoked_at = ?
            WHERE event_id = ? AND user_id = ? AND status = 'active'`,
      args: [new Date().toISOString(), eventId, sanitizeText(req.params.userId, 100)],
    });
    if (update.rowsAffected === 0) {
      res.status(404).json({ error: 'Collaborateur actif introuvable.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/dashboard/events/:id/collaborators/leave', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const role = await getEventAccessRole(eventId, req.session);
    if (role === 'owner') {
      res.status(403).json({ error: 'Le propriétaire ne peut pas quitter sa propre équipe.' });
      return;
    }
    if (!role) {
      res.status(404).json({ error: 'Aucune adhésion active à cette équipe.' });
      return;
    }
    await db.execute({
      sql: `UPDATE event_collaborators SET status = 'revoked', revoked_at = ?
            WHERE event_id = ? AND user_id = ? AND status = 'active'`,
      args: [new Date().toISOString(), eventId, req.session!.userId],
    });
    res.json({ ok: true });
  });

  router.get('/dashboard/donations', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId || req.session?.role !== 'organizer') {
      res.status(403).json({ error: 'Un compte organisateur est requis.' });
      return;
    }
    const [campaigns, donors] = await Promise.all([
      db.execute({
        sql: `SELECT e.id, e.slug, e.title, e.description, e.cover_image, e.status, e.currency,
                     e.created_at, dc.goal_amount, dc.suggested_amounts_json,
                     dc.allow_custom_amount,
                     COALESCE(SUM(d.amount), 0) AS gross_amount,
                     COALESCE(SUM(l.payment_fee), 0) AS payment_fees,
                     COUNT(d.id) AS donor_count
              FROM events e
              JOIN donation_campaigns dc ON dc.event_id = e.id
              LEFT JOIN donations d ON d.event_id = e.id
              LEFT JOIN transactions_ledger l ON l.order_id = d.order_id
              WHERE e.organization_id = ?
              GROUP BY e.id
              ORDER BY e.created_at DESC`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT d.id, d.event_id, e.title AS campaign_title,
                     CASE WHEN d.anonymous = 1 THEN 'Anonyme' ELSE d.donor_name END AS donor_name,
                     d.donor_phone,
                     d.donor_email, d.anonymous, d.amount, d.currency, d.created_at
              FROM donations d JOIN events e ON e.id = d.event_id
              WHERE e.organization_id = ?
              ORDER BY d.created_at DESC LIMIT 500`,
        args: [orgId],
      }),
    ]);
    res.json({
      campaigns: campaigns.rows,
      donations: donors.rows,
      commissionPercent: DONATION_COMMISSION_PERCENT,
    });
  });

  router.post('/dashboard/donations', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId || req.session?.role !== 'organizer') {
      res.status(403).json({ error: 'Un compte organisateur est requis pour créer une campagne de dons.' });
      return;
    }
    if (!(await organizationHasApprovedKyc(orgId))) {
      res.status(403).json({
        error: 'Vérifiez votre identité avant de créer une campagne de dons.',
        code: 'KYC_REQUIRED',
      });
      return;
    }
    const body = req.body || {};
    const title = sanitizeText(body.title, 160);
    const description = sanitizeText(body.description, 3000);
    if (!title || description.length < 10) {
      res.status(400).json({ error: 'Un titre et une description de 10 caractères minimum sont requis.' });
      return;
    }
    if (!isPublicR2ImageUrl(body.coverImage)) {
      res.status(400).json({ error: 'Envoyez d’abord une image de couverture vers R2.' });
      return;
    }
    const rawGoal = body.goalAmount === '' || body.goalAmount == null ? null : Number(body.goalAmount);
    if (rawGoal !== null && (!Number.isSafeInteger(rawGoal) || rawGoal < 1 || rawGoal > 1_000_000_000_000)) {
      res.status(400).json({ error: 'L’objectif doit être un montant positif valide.' });
      return;
    }
    const suggestedAmounts: number[] = Array.isArray(body.suggestedAmounts)
      ? Array.from(new Set<number>(body.suggestedAmounts.map((value: unknown) => Number(value))))
      : [];
    const allowCustomAmount = body.allowCustomAmount !== false;
    if (
      suggestedAmounts.length > 8 ||
      suggestedAmounts.some((amount) => !Number.isSafeInteger(amount) || amount < 100 || amount > 1_000_000_000) ||
      (!allowCustomAmount && suggestedAmounts.length === 0)
    ) {
      res.status(400).json({ error: 'Les montants suggérés sont invalides.' });
      return;
    }

    const org = await db.execute({
      sql: `SELECT country FROM organizations WHERE id = ? AND status = 'active'`,
      args: [orgId],
    });
    if (!org.rows[0]) {
      res.status(404).json({ error: 'Organisation introuvable.' });
      return;
    }
    const country = String(org.rows[0].country || 'BJ');
    const currency = DEFAULT_COUNTRIES.find((item) => item.code === country)?.currency || 'XOF';
    const eventId = generateId('don');
    const baseSlug = slugifyOrganizationName(title);
    const slug = `${baseSlug}-${generateId().slice(0, 5).toLowerCase()}`;
    const now = new Date().toISOString();
    const endsAt = new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString();
    const transaction = await db.transaction('write');
    try {
      await transaction.execute({
        sql: `INSERT INTO events
                (id, organization_id, slug, title, description, country, city, category_tag, type, status,
                 starts_at, ends_at, cover_image, vote_price, currency, created_at, rules_text)
              VALUES (?, ?, ?, ?, ?, ?, '', 'Dons', 'donation', 'draft', ?, ?, ?, 0, ?, ?, '')`,
        args: [eventId, orgId, slug, title, description, country, now, endsAt, String(body.coverImage), currency, now],
      });
      await transaction.execute({
        sql: `INSERT INTO donation_campaigns
                (id, event_id, goal_amount, suggested_amounts_json, allow_custom_amount)
              VALUES (?, ?, ?, ?, ?)`,
        args: [
          generateId('dcp'),
          eventId,
          rawGoal,
          JSON.stringify(suggestedAmounts.sort((a, b) => a - b)),
          allowCustomAmount ? 1 : 0,
        ],
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
    await logAudit(req.session!.userId, 'CREATE_DONATION_CAMPAIGN', eventId, { title });
    await notifyAdmins({
      type: 'donation_campaign_created',
      title: 'Nouvelle campagne de dons créée',
      message: `La campagne « ${title} » a été créée en brouillon.`,
      link: `/admin/evenements/${eventId}`,
    }).catch((error: unknown) => console.error('Could not notify admins about donation campaign creation:', error));
    res.status(201).json({ id: eventId, slug, status: 'draft' });
  });

  router.post('/dashboard/donations/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const role = await getEventAccessRole(eventId, req.session);
    const eventResult = await db.execute({
      sql: `SELECT id, title, organization_id, status FROM events WHERE id = ? AND type = 'donation'`,
      args: [eventId],
    });
    const event = eventResult.rows[0];
    if (!event || role !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire de cette campagne peut la soumettre.' });
      return;
    }
    if (!(await organizationHasApprovedKyc(String(event.organization_id)))) {
      res.status(403).json({ error: 'Vérifiez votre identité avant de soumettre cette campagne.', code: 'KYC_REQUIRED' });
      return;
    }
    const updated = await db.execute({
      sql: `UPDATE events SET status = 'pending', rejection_reason = NULL
            WHERE id = ? AND type = 'donation' AND status IN ('draft', 'rejected')`,
      args: [eventId],
    });
    if (updated.rowsAffected !== 1) {
      res.status(409).json({ error: 'Seul un brouillon ou une campagne refusée peut être soumise.' });
      return;
    }
    await notifyAdmins({
      type: 'donation_campaign_submitted',
      title: 'Campagne de dons à valider',
      message: `« ${String(event.title)} » a été soumise pour validation.`,
      link: `/admin/evenements/${eventId}`,
    }).catch((error: unknown) => console.error('Could not notify admins about donation submission:', error));
    res.json({ ok: true, status: 'pending' });
  });

  router.post('/dashboard/donations/:id/close', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    if (await getEventAccessRole(eventId, req.session) !== 'owner') {
      res.status(403).json({ error: 'Seul le propriétaire peut clôturer cette campagne.' });
      return;
    }
    const now = new Date().toISOString();
    const closed = await db.execute({
      sql: `UPDATE events SET status = 'ended', ends_at = ?
            WHERE id = ? AND type = 'donation' AND status IN ('live', 'upcoming')`,
      args: [now, eventId],
    });
    if (closed.rowsAffected !== 1) {
      res.status(409).json({ error: 'Cette campagne ne peut pas être clôturée dans son état actuel.' });
      return;
    }
    res.json({ ok: true, status: 'ended' });
  });

  router.get('/donations/:slug', async (req, res) => {
    const slug = sanitizeText(req.params.slug, 120);
    const eventResult = await db.execute({
      sql: `SELECT e.id, e.slug, e.title, e.description, e.country, e.city, e.cover_image, e.currency, e.status,
                   dc.goal_amount, dc.suggested_amounts_json, dc.allow_custom_amount,
                   COALESCE(SUM(d.amount), 0) AS raised_amount, COUNT(d.id) AS donor_count
            FROM events e JOIN donation_campaigns dc ON dc.event_id = e.id
            LEFT JOIN donations d ON d.event_id = e.id
            WHERE e.slug = ? AND e.type = 'donation' AND e.status IN ('live', 'upcoming', 'ended')
            GROUP BY e.id`,
      args: [slug],
    });
    const event = eventResult.rows[0];
    if (!event) {
      res.status(404).json({ error: 'Campagne de dons introuvable.' });
      return;
    }
    let suggestedAmounts: number[];
    try {
      suggestedAmounts = JSON.parse(String(event.suggested_amounts_json || '[]')) as number[];
    } catch (error) {
      console.error('Invalid suggested amounts in donation campaign:', event.id, error);
      suggestedAmounts = [];
    }
    const { suggested_amounts_json: _suggested, ...campaign } = event;
    res.json({ campaign, suggestedAmounts });
  });

  router.post('/dashboard/events', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.status(400).json({ error: 'Organisation requise.' });
      return;
    }

    const body = req.body || {};
    const submittedCandidates = Array.isArray(body.candidates) ? body.candidates : [];
    const submitForReview = Boolean(body.submitForReview);
    if (body.publishNow && req.session?.role !== 'super_admin') {
      res.status(403).json({ error: 'La publication directe est réservée à l’administration.' });
      return;
    }
    if (req.session?.role !== 'super_admin' && !(await organizationHasApprovedKyc(orgId))) {
      res.status(403).json({
        error: 'Vérifiez votre identité avant de créer ou soumettre un événement.',
        code: 'KYC_REQUIRED',
      });
      return;
    }
    const title = sanitizeText(body.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Le titre est obligatoire.' });
      return;
    }
    if (!isPublicR2ImageUrl(body.coverImage)) {
      res.status(400).json({ error: 'Envoyez d’abord une image de couverture JPEG, PNG ou WebP vers R2.' });
      return;
    }
    if (body.logoImage && !isPublicR2ImageUrl(body.logoImage)) {
      res.status(400).json({ error: 'Envoyez d’abord le logo de l’événement vers R2.' });
      return;
    }
    if (
      submittedCandidates.some((candidate: Record<string, unknown>) => {
        const photo = candidate.photo;
        return (
          photo !== undefined &&
          photo !== '' &&
          !(typeof photo === 'string' && photo.startsWith('svg:')) &&
          !isPublicR2ImageUrl(photo)
        );
      })
    ) {
      res.status(400).json({ error: 'Les photos de candidats doivent être envoyées vers R2 avant la création.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const startDate = body.startsAt ? new Date(String(body.startsAt)) : new Date(nowIso);
    const endDate = body.endsAt ? new Date(String(body.endsAt)) : new Date(Date.now() + 14 * 86400_000);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate.getTime() <= startDate.getTime()
    ) {
      res.status(400).json({ error: 'La date de fin doit être postérieure à la date de début.' });
      return;
    }
    const startsAt = startDate.toISOString();
    const endsAt = endDate.toISOString();

    const baseSlug = sanitizeText(body.slug || title, 100)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = `${baseSlug || 'evenement'}-${generateId().slice(0, 4)}`;
    const eventId = generateId('evt');

    const evType = ['vote', 'ticket', 'both'].includes(body.type) ? body.type : 'both';
    const voteMode = ['free', 'paid', 'mixed'].includes(body.voteMode) ? body.voteMode : 'paid';
    const visibility = body.visibility === 'unlisted' ? 'unlisted' : 'public';
    const status = body.publishNow ? 'live' : submitForReview ? 'pending' : 'draft';
    const requestedVotePrice = Number(body.votePrice ?? 100);
    if (!Number.isFinite(requestedVotePrice) || requestedVotePrice < 0 || (voteMode !== 'free' && requestedVotePrice < 50)) {
      res.status(400).json({ error: 'Le prix du vote doit être un montant valide supérieur ou égal à 50.' });
      return;
    }
    if (submitForReview && (evType === 'vote' || evType === 'both') && submittedCandidates.length < 2) {
      res.status(400).json({ error: 'Ajoutez au moins deux candidats avant de soumettre le vote.' });
      return;
    }
    const ticketTypes = Array.isArray(body.ticketTypes) ? body.ticketTypes : [];
    if (submitForReview && (evType === 'ticket' || evType === 'both') && ticketTypes.length < 1) {
      res.status(400).json({ error: 'Ajoutez au moins un type de billet avant de soumettre la billetterie.' });
      return;
    }
    if (ticketTypes.some((ticket: Record<string, unknown>) => {
      const price = Number(ticket.price ?? 0);
      const stock = Number(ticket.stock ?? 100);
      return Boolean(ticket.name) && (!Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0);
    })) {
      res.status(400).json({ error: 'Le prix et le stock des billets doivent être valides.' });
      return;
    }
    const votePrice = voteMode === 'free' ? 0 : Math.floor(requestedVotePrice);
    const currency = sanitizeText(body.currency, 5) || 'XOF';
    const hideRanking = Boolean(body.hideRanking);

    const coverImage = sanitizeImageUrl(body.coverImage);
    const logoImage = body.logoImage ? sanitizeImageUrl(body.logoImage) : '';

    const creationStatements: { sql: string; args: (string | number)[] }[] = [];
    creationStatements.push({
      sql: `INSERT INTO events (id, organization_id, slug, title, description, country, city, category_tag, type, status, starts_at, ends_at, cover_image, logo_image, accent_choice, vote_price, currency, is_featured, stage_mode, current_stage, jury_weight_pct, visibility, vote_mode, rules_text, venue, address, created_at, badge_enabled)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '#2F5BFF', ?, ?, 0, ?, 'finale', ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        eventId,
        orgId,
        slug,
        title,
        sanitizeText(body.description, 2000),
        sanitizeText(body.country, 4) || 'BJ',
        sanitizeText(body.city, 80),
        sanitizeText(body.categoryTag, 80) || (evType === 'ticket' ? 'Événement' : 'Votes & Awards'),
        evType,
        status,
        startsAt,
        endsAt,
        coverImage,
        logoImage,
        votePrice,
        currency,
        body.stageMode === 'multi_stage' ? 'multi_stage' : 'single',
        Number(body.juryWeightPct ?? 0),
        visibility,
        voteMode,
        sanitizeText(body.rulesText, 3000),
        sanitizeText(body.venue, 120),
        sanitizeText(body.address, 200),
        nowIso,
        body.type === 'ticket' && body.badgeEnabled !== false ? 1 : 0,
      ],
    });

    const vis = body.settings || {};
    const allowFreeVote = voteMode === 'free' || voteMode === 'mixed' ? 1 : vis.allow_daily_free_vote ? 1 : 0;
    creationStatements.push({
      sql: `INSERT INTO event_settings (event_id, show_vote_counts, show_percentages, ranking_mode, results_timing, show_total_votes, show_voter_count, show_countdown, show_candidate_media, show_sponsors, show_live_feed, show_participation_gauge, allow_candidate_share, show_vote_price, enable_final_results_page, allow_daily_free_vote, max_votes_per_person, vote_target_goal)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        eventId,
        hideRanking ? 0 : vis.show_vote_counts === false ? 0 : 1,
        hideRanking ? 0 : vis.show_percentages === false ? 0 : 1,
        hideRanking ? 'none' : vis.ranking_mode || 'full',
        hideRanking ? 'after_close' : vis.results_timing || 'live',
        vis.show_total_votes === false ? 0 : 1,
        vis.show_voter_count === false ? 0 : 1,
        vis.show_countdown === false ? 0 : 1,
        vis.show_candidate_media === false ? 0 : 1,
        vis.show_sponsors === false ? 0 : 1,
        vis.show_live_feed === false ? 0 : 1,
        vis.show_participation_gauge === false ? 0 : 1,
        vis.allow_candidate_share === false ? 0 : 1,
        voteMode === 'free' ? 0 : vis.show_vote_price === false ? 0 : 1,
        vis.enable_final_results_page === false ? 0 : 1,
        allowFreeVote,
        Number(vis.max_votes_per_person ?? 0),
        Number(vis.vote_target_goal ?? 10000),
      ],
    });

    // Categories
    const categories =
      Array.isArray(body.categories) && body.categories.length > 0
        ? body.categories
        : [{ name: 'Catégorie Générale', description: '' }];
    const catIdMap: string[] = [];
    for (let i = 0; i < categories.length; i++) {
      const catId = generateId('cat');
      catIdMap.push(catId);
      creationStatements.push({
        sql: `INSERT INTO categories (id, event_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`,
        args: [
          catId,
          eventId,
          sanitizeText(categories[i].name, 100) || `Catégorie ${i + 1}`,
          sanitizeText(categories[i].description, 300),
          i + 1,
        ],
      });
    }

    // Candidates
    const candidates = Array.isArray(body.candidates) ? body.candidates : [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cname = sanitizeText(c.name, 120);
      if (!cname) continue;
      const cslug = cname.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `cand-${i + 1}`;
      const catId = catIdMap[Number(c.categoryIndex ?? 0)] || catIdMap[0];
      const initials = cname
        .split(' ')
        .map((p: string) => p[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase();
      creationStatements.push({
        sql: `INSERT INTO candidates (id, event_id, category_id, number, name, bio, photo, video_url, slug, nominee_code, nominee_phone, jury_score, stage, active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'finale', 1)`,
        args: [
          generateId('cand'),
          eventId,
          catId,
          sanitizeText(c.number, 8) || String(i + 1).padStart(2, '0'),
          cname,
          sanitizeText(c.bio, 500),
          sanitizeImageUrl(c.photo) || `svg:${initials}`,
          sanitizeText(c.videoUrl, 300),
          `${cslug}-${i + 1}`,
          `VL-${generateId().slice(0, 4).toUpperCase()}`,
          sanitizePhone(String(c.phone || '')),
        ],
      });
    }

    // Vote packs
    if (votePrice > 0) {
      for (const qty of [1, 5, 10, 25, 50, 100]) {
        creationStatements.push({
          sql: `INSERT INTO vote_packs (id, event_id, quantity, price, label) VALUES (?, ?, ?, ?, ?)`,
          args: [generateId('pack'), eventId, qty, qty * votePrice, qty === 1 ? 'Vote unitaire' : `Pack ${qty} votes`],
        });
      }
    }

    // Ticket types
    for (const tt of ticketTypes) {
      if (!tt.name) continue;
      const price = Number(tt.price ?? 0);
      const stock = Number(tt.stock ?? 100);
      creationStatements.push({
        sql: `INSERT INTO ticket_types (id, event_id, name, description, price, stock, sold_count, sales_start, sales_end, max_per_order)
              VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        args: [
          generateId('tt'),
          eventId,
          sanitizeText(tt.name, 100),
          sanitizeText(tt.description, 300),
          Math.floor(price),
          stock,
          tt.salesStart || nowIso,
          tt.salesEnd || endsAt,
          Math.max(1, Number(tt.maxPerOrder ?? 10)),
        ],
      });
    }

    try {
      await db.batch(creationStatements, 'write');
    } catch (error) {
      console.error('Event creation transaction failed:', { eventId, organizationId: orgId, error });
      throw error;
    }

    await logAudit(req.session!.userId, 'CREATE_EVENT', eventId, { title, status, type: evType, voteMode });
    await notifyAdmins({
      type: 'event_created',
      title: 'Nouvel événement créé',
      message: `Un organisateur a créé « ${title} » (${evType}), statut : ${status}.`,
      link: `/admin/evenements/${eventId}`,
    }).catch((error: unknown) => console.error('Could not notify admins about event creation:', error));
    res.status(201).json({ id: eventId, slug, status });
  });

  router.get('/dashboard/events/:id/manage', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    if (!ev) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (!accessRole || accessRole === 'scanner') {
      res.status(403).json({ error: 'Accès refusé à cet événement.' });
      return;
    }

    const [
      settingsResult,
      categoriesResult,
      candidatesResult,
      votesResult,
      ordersResult,
      ticketTypesResult,
      ticketsResult,
      promosResult,
      sponsorsResult,
      visitsResult,
      auditLogsResult,
    ] = await Promise.all([
      db.execute({ sql: `SELECT * FROM event_settings WHERE event_id = ?`, args: [eventId] }),
      db.execute({ sql: `SELECT * FROM categories WHERE event_id = ? ORDER BY sort_order ASC`, args: [eventId] }),
      db.execute({
        sql: `SELECT c.*,
                (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0) as votes_sum,
                (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0 AND v.source = 'paid') as paid_votes,
                (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 0 AND v.source = 'free') as free_votes,
                (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v WHERE v.candidate_id = c.id AND v.cancelled = 1) as cancelled_votes
              FROM candidates c WHERE c.event_id = ? ORDER BY c.number ASC`,
        args: [eventId],
      }),
      db.execute({
        sql: `SELECT v.*, c.name as candidate_name, o.phone as payer_phone, o.amount as order_amount, o.payment_method
              FROM votes v
              JOIN candidates c ON v.candidate_id = c.id
              LEFT JOIN orders o ON v.order_id = o.id
              WHERE v.event_id = ? ORDER BY v.created_at DESC LIMIT 120`,
        args: [eventId],
      }),
      db.execute({
        sql: `SELECT o.*, l.platform_commission, l.payment_fee, l.organizer_net
              FROM orders o
              LEFT JOIN transactions_ledger l ON l.order_id = o.id
              WHERE o.event_id = ?
              ORDER BY o.created_at DESC LIMIT 120`,
        args: [eventId],
      }),
      db.execute({ sql: `SELECT * FROM ticket_types WHERE event_id = ? ORDER BY price ASC`, args: [eventId] }),
      db.execute({
        sql: `SELECT t.*, tt.name as ticket_type_name FROM tickets t JOIN ticket_types tt ON t.ticket_type_id = tt.id WHERE t.event_id = ? ORDER BY t.created_at DESC`,
        args: [eventId],
      }),
      db.execute({ sql: `SELECT * FROM promo_codes WHERE event_id = ?`, args: [eventId] }),
      db.execute({ sql: `SELECT * FROM sponsors WHERE event_id = ?`, args: [eventId] }),
      db.execute({
        sql: `SELECT visitor_hash, source, country, device, created_at FROM event_visits WHERE event_id = ? ORDER BY created_at DESC LIMIT 500`,
        args: [eventId],
      }),
      db.execute({
        sql: `SELECT * FROM audit_logs WHERE target = ? OR details_json LIKE ? ORDER BY created_at DESC LIMIT 25`,
        args: [eventId, `%${eventId}%`],
      }),
    ]);

    const settings = settingsResult.rows[0];
    const categories = categoriesResult.rows;
    const candidates = candidatesResult.rows;
    const votes = votesResult.rows;
    const orders = ordersResult.rows;
    const ticketTypes = ticketTypesResult.rows;
    const tickets = ticketsResult.rows;
    const promos = promosResult.rows;
    const sponsors = sponsorsResult.rows;
    const visits = visitsResult.rows;
    const auditLogs = auditLogsResult.rows;

    res.json({
      event: ev,
      settings,
      categories,
      candidates,
      votes: accessRole === 'gestionnaire' ? [] : votes,
      orders: accessRole === 'gestionnaire' ? [] : orders,
      ticketTypes,
      tickets: accessRole === 'gestionnaire'
        ? tickets.map(({ buyer_phone: _buyerPhone, buyer_email: _buyerEmail, ...ticket }) => ticket)
        : tickets,
      promos,
      sponsors,
      visits,
      auditLogs,
      accessRole,
      commissionRates: {
        vote: VOTE_COMMISSION_PERCENT,
        ticket: TICKET_COMMISSION_PERCENT,
        donation: DONATION_COMMISSION_PERCENT,
      },
    });
  });

  router.put('/dashboard/events/:id/settings', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (accessRole !== 'owner' && accessRole !== 'gestionnaire') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const b = req.body || {};
    await db.execute({
      sql: `UPDATE event_settings SET
              show_vote_counts = ?,
              show_percentages = ?,
              ranking_mode = ?,
              results_timing = ?,
              show_total_votes = ?,
              show_voter_count = ?,
              show_countdown = ?,
              show_candidate_media = ?,
              show_sponsors = ?,
              show_live_feed = ?,
              show_participation_gauge = ?,
              allow_candidate_share = ?,
              show_vote_price = ?,
              enable_final_results_page = ?,
              allow_daily_free_vote = ?,
              max_votes_per_person = ?,
              vote_target_goal = ?
            WHERE event_id = ?`,
      args: [
        b.show_vote_counts ? 1 : 0,
        b.show_percentages ? 1 : 0,
        ['full', 'top3', 'none'].includes(b.ranking_mode) ? b.ranking_mode : 'full',
        b.results_timing === 'after_close' ? 'after_close' : 'live',
        b.show_total_votes ? 1 : 0,
        b.show_voter_count ? 1 : 0,
        b.show_countdown ? 1 : 0,
        b.show_candidate_media ? 1 : 0,
        b.show_sponsors ? 1 : 0,
        b.show_live_feed ? 1 : 0,
        b.show_participation_gauge ? 1 : 0,
        b.allow_candidate_share ? 1 : 0,
        b.show_vote_price ? 1 : 0,
        b.enable_final_results_page ? 1 : 0,
        b.allow_daily_free_vote ? 1 : 0,
        Math.max(0, Number(b.max_votes_per_person ?? 0)),
        Math.max(100, Number(b.vote_target_goal ?? 10000)),
        eventId,
      ],
    });
    await logAudit(req.session!.userId, 'UPDATE_VISIBILITY_SETTINGS', eventId, b);
    res.json({ ok: true });
  });

  router.put('/dashboard/events/:id', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (!ev || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const b = req.body || {};
    if (
      ['live', 'upcoming'].includes(String(b.status)) &&
      req.session?.role !== 'super_admin' &&
      !(await organizationHasApprovedKyc(String(ev.organization_id)))
    ) {
      res.status(403).json({ error: 'Votre identité doit être approuvée avant de publier un événement.' });
      return;
    }
    const startDate = b.startsAt ? new Date(String(b.startsAt)) : new Date(String(ev.starts_at));
    const endDate = b.endsAt ? new Date(String(b.endsAt)) : new Date(String(ev.ends_at));
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate.getTime() <= startDate.getTime()
    ) {
      res.status(400).json({ error: 'La date de fin doit être postérieure à la date de début.' });
      return;
    }
    const startsAt = startDate.toISOString();
    const endsAt = endDate.toISOString();
    const allowedStatus = accessRole === 'gestionnaire'
      ? b.status === 'ended' && ['live', 'upcoming'].includes(String(ev.status)) ? 'ended' : ev.status
      : b.status === 'ended' && ['live', 'upcoming'].includes(String(ev.status))
        ? 'ended'
        : ev.status === 'rejected'
          ? 'draft'
          : ev.status;
    const voteMode = ['free', 'paid', 'mixed'].includes(b.voteMode) ? b.voteMode : String(ev.vote_mode || 'paid');
    const votePrice = voteMode === 'free' ? 0 : b.votePrice !== undefined ? Math.max(0, Number(b.votePrice)) : Number(ev.vote_price);
    if (!Number.isFinite(votePrice) || (voteMode !== 'free' && votePrice < 50)) {
      res.status(400).json({ error: 'Le prix du vote doit être un montant valide supérieur ou égal à 50.' });
      return;
    }
    const visibility = b.visibility === 'unlisted' ? 'unlisted' : b.visibility === 'public' ? 'public' : String(ev.visibility || 'public');
    const sanitizedCover = sanitizeImageUrl(b.coverImage);
    const coverImage =
      b.coverImage === undefined
        ? String(ev.cover_image)
        : sanitizedCover || (String(b.coverImage) === String(ev.cover_image) ? String(ev.cover_image) : '');
    if (!coverImage) {
      res.status(400).json({ error: 'La couverture doit être envoyée vers R2 avant l’enregistrement.' });
      return;
    }
    const sanitizedLogo = sanitizeImageUrl(b.logoImage);
    const logoImage =
      b.logoImage === undefined
        ? String(ev.logo_image || '')
        : sanitizedLogo || (String(b.logoImage) === String(ev.logo_image || '') ? String(ev.logo_image || '') : '');
    if (b.logoImage && !logoImage) {
      res.status(400).json({ error: 'Le logo doit être envoyé vers R2 avant l’enregistrement.' });
      return;
    }

    await db.execute({
      sql: `UPDATE events SET
              title = ?, description = ?, rules_text = ?, category_tag = ?, visibility = ?, vote_mode = ?, vote_price = ?, currency = ?,
              starts_at = ?, ends_at = ?, venue = ?, address = ?, city = ?, country = ?, cover_image = ?, logo_image = ?,
              status = ?, badge_enabled = ?, rejection_reason = CASE WHEN status = 'rejected' THEN NULL ELSE rejection_reason END,
              current_stage = ?, jury_weight_pct = ?
            WHERE id = ?`,
      args: [
        b.title !== undefined ? sanitizeText(b.title, 160) || ev.title : ev.title,
        b.description !== undefined ? sanitizeText(b.description, 2000) : ev.description,
        b.rulesText !== undefined ? sanitizeText(b.rulesText, 3000) : ev.rules_text || '',
        b.categoryTag !== undefined ? sanitizeText(b.categoryTag, 80) || ev.category_tag : ev.category_tag,
        visibility,
        voteMode,
        votePrice,
        b.currency ? sanitizeText(b.currency, 5) : ev.currency,
        startsAt,
        endsAt,
        b.venue !== undefined ? sanitizeText(b.venue, 120) : ev.venue || '',
        b.address !== undefined ? sanitizeText(b.address, 200) : ev.address || '',
        b.city !== undefined ? sanitizeText(b.city, 80) : ev.city,
        b.country !== undefined ? sanitizeText(b.country, 4) || ev.country : ev.country,
        coverImage,
        logoImage,
        allowedStatus,
        b.badgeEnabled === undefined ? Number(ev.badge_enabled || 0) : b.badgeEnabled ? 1 : 0,
        sanitizeText(b.current_stage, 32) || ev.current_stage,
        Number(b.jury_weight_pct ?? ev.jury_weight_pct),
        eventId,
      ],
    });

    if (b.hideRanking !== undefined) {
      const hide = Boolean(b.hideRanking);
      await db.execute({
        sql: `UPDATE event_settings SET results_timing = ?, ranking_mode = ?, show_vote_counts = ?, show_percentages = ? WHERE event_id = ?`,
        args: [hide ? 'after_close' : 'live', hide ? 'none' : 'full', hide ? 0 : 1, hide ? 0 : 1, eventId],
      });
    }
    if (b.voteMode !== undefined) {
      await db.execute({
        sql: `UPDATE event_settings SET allow_daily_free_vote = ?, show_vote_price = ? WHERE event_id = ?`,
        args: [voteMode === 'free' || voteMode === 'mixed' ? 1 : 0, voteMode === 'free' ? 0 : 1, eventId],
      });
    }
    if (b.votePrice !== undefined || b.voteMode !== undefined) {
      await db.execute({ sql: `DELETE FROM vote_packs WHERE event_id = ?`, args: [eventId] });
      if (votePrice > 0) {
        for (const qty of [1, 5, 10, 25, 50, 100]) {
          await db.execute({
            sql: `INSERT INTO vote_packs (id, event_id, quantity, price, label) VALUES (?, ?, ?, ?, ?)`,
            args: [generateId('pack'), eventId, qty, qty * votePrice, qty === 1 ? 'Vote unitaire' : `Pack ${qty} votes`],
          });
        }
      }
    }

    res.json({ ok: true, slug: ev.slug });
  });

  router.post('/dashboard/events/:id/publish', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (!ev || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (!['draft', 'rejected'].includes(String(ev.status))) {
      res.status(409).json({ error: 'Seul un brouillon ou un événement refusé peut être soumis à nouveau.' });
      return;
    }
    if (
      req.session?.role !== 'super_admin' &&
      !(await organizationHasApprovedKyc(String(ev.organization_id)))
    ) {
      res.status(403).json({ error: 'Votre identité doit être approuvée avant de publier un événement. Vos brouillons restent accessibles.' });
      return;
    }
    if (ev.type === 'vote' || ev.type === 'both') {
      const candCountRes = await db.execute({
        sql: `SELECT COUNT(*) as cnt FROM candidates WHERE event_id = ? AND active = 1`,
        args: [eventId],
      });
      if (Number(candCountRes.rows[0]?.cnt ?? 0) < 2) {
        res.status(400).json({ error: 'Ajoutez au moins deux candidats pour pouvoir publier le vote.' });
        return;
      }
    }
    if (ev.type === 'ticket' || ev.type === 'both') {
      const ttCountRes = await db.execute({
        sql: `SELECT COUNT(*) as cnt FROM ticket_types WHERE event_id = ?`,
        args: [eventId],
      });
      if (Number(ttCountRes.rows[0]?.cnt ?? 0) < 1) {
        res.status(400).json({ error: 'Ajoutez au moins un type de billet avant de publier.' });
        return;
      }
    }
    const updated = await db.execute({
      sql: `UPDATE events SET status = 'pending', rejection_reason = NULL WHERE id = ? AND status IN ('draft', 'rejected')`,
      args: [eventId],
    });
    if (updated.rowsAffected !== 1) {
      res.status(409).json({ error: 'Le statut de cet événement a changé. Actualisez la page.' });
      return;
    }
    await logAudit(req.session!.userId, 'SUBMIT_EVENT_REVIEW', eventId, { slug: ev.slug });
    await notifyAdmins({
      type: 'event_submitted',
      title: 'Événement soumis à validation',
      message: `« ${String(ev.title)} » a été soumis pour validation.`,
      link: `/admin/evenements/${eventId}`,
    }).catch((error: unknown) => console.error('Could not notify admins about event submission:', error));
    res.json({ ok: true, status: 'pending', slug: ev.slug });
  });

  router.delete('/dashboard/events/:id', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    if (!ev || (await getEventAccessRole(eventId, req.session)) !== 'owner') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (ev.status === 'pending') {
      res.status(409).json({ error: 'Un événement en attente de validation ne peut pas être supprimé.' });
      return;
    }
    const paidRes = await db.execute({
      sql: `SELECT COUNT(*) as cnt FROM orders WHERE event_id = ? AND status = 'paid'`,
      args: [eventId],
    });
    if (Number(paidRes.rows[0]?.cnt ?? 0) > 0) {
      res.status(400).json({ error: 'Impossible de supprimer un événement ayant déjà reçu des paiements.' });
      return;
    }
    for (const sql of [
      `DELETE FROM event_settings WHERE event_id = ?`,
      `DELETE FROM categories WHERE event_id = ?`,
      `DELETE FROM candidates WHERE event_id = ?`,
      `DELETE FROM vote_packs WHERE event_id = ?`,
      `DELETE FROM ticket_types WHERE event_id = ?`,
      `DELETE FROM promo_codes WHERE event_id = ?`,
      `DELETE FROM sponsors WHERE event_id = ?`,
      `DELETE FROM event_visits WHERE event_id = ?`,
      `DELETE FROM events WHERE id = ?`,
    ]) {
      await db.execute({ sql, args: [eventId] });
    }
    await logAudit(req.session!.userId, 'DELETE_EVENT', eventId, { title: ev.title });
    res.json({ ok: true });
  });

  router.post('/dashboard/events/:id/candidates', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (accessRole !== 'owner' && accessRole !== 'gestionnaire') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId, true);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const { name, number, categoryId, bio, photo, phone } = req.body || {};
    const cleanName = sanitizeText(name, 120);
    if (!cleanName) {
      res.status(400).json({ error: 'Le nom du candidat est requis.' });
      return;
    }
    if (
      photo &&
      !(typeof photo === 'string' && photo.startsWith('svg:')) &&
      !isPublicR2ImageUrl(photo)
    ) {
      res.status(400).json({ error: 'Envoyez d’abord la photo du candidat vers R2.' });
      return;
    }
    let resolvedCatId = sanitizeText(categoryId, 80);
    if (!resolvedCatId) {
      const firstCat = (await db.execute({ sql: `SELECT id FROM categories WHERE event_id = ? LIMIT 1`, args: [eventId] })).rows[0];
      if (firstCat) {
        resolvedCatId = String(firstCat.id);
      } else {
        resolvedCatId = generateId('cat');
        await db.execute({
          sql: `INSERT INTO categories (id, event_id, name, description, sort_order) VALUES (?, ?, 'Catégorie Générale', '', 1)`,
          args: [resolvedCatId, eventId],
        });
      }
    }
    const initials = cleanName
      .split(' ')
      .map((p: string) => p[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const id = generateId('cand');
    const slug = `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${generateId().slice(0, 3)}`;
    await db.execute({
      sql: `INSERT INTO candidates (id, event_id, category_id, number, name, bio, photo, video_url, slug, nominee_code, nominee_phone, jury_score, stage, active)
            VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 0, 'finale', 1)`,
      args: [
        id,
        eventId,
        resolvedCatId,
        sanitizeText(number, 8) || '01',
        cleanName,
        sanitizeText(bio, 500),
        sanitizeImageUrl(photo) || `svg:${initials}`,
        slug,
        `VL-${generateId().slice(0, 4).toUpperCase()}`,
        sanitizePhone(String(phone || '')),
      ],
    });
    res.status(201).json({ id, slug });
  });

  router.put('/dashboard/candidates/:candId', requireAuth, async (req: AuthedRequest, res) => {
    const candId = sanitizeText(req.params.candId);
    const { active, number, name, bio, categoryId, juryScore, photo, phone } = req.body || {};
    const candRes = await db.execute({
      sql: `SELECT c.*, e.organization_id FROM candidates c JOIN events e ON c.event_id = e.id WHERE c.id = ?`,
      args: [candId],
    });
    const cand = candRes.rows[0];
    const accessRole = cand ? await getEventAccessRole(String(cand.event_id), req.session) : null;
    if (!cand || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(String(cand.event_id), true);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    if (
      photo &&
      String(photo) !== String(cand.photo) &&
      !String(photo).startsWith('svg:') &&
      !isPublicR2ImageUrl(photo)
    ) {
      res.status(400).json({ error: 'Envoyez d’abord la photo du candidat vers R2.' });
      return;
    }
    const updatedName = sanitizeText(name, 120) || String(cand.name);
    const initials = updatedName
      .split(' ')
      .map((p: string) => p[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const nextPhoto = photo !== undefined ? sanitizeImageUrl(photo) || `svg:${initials}` : String(cand.photo);

    await db.execute({
      sql: `UPDATE candidates SET active = ?, number = ?, name = ?, bio = ?, category_id = ?, jury_score = ?, photo = ?, nominee_phone = ? WHERE id = ?`,
      args: [
        active === undefined ? cand.active : active ? 1 : 0,
        sanitizeText(number, 8) || cand.number,
        updatedName,
        bio !== undefined ? sanitizeText(bio, 500) : cand.bio,
        categoryId || cand.category_id,
        juryScore !== undefined ? Number(juryScore) : Number(cand.jury_score),
        nextPhoto,
        phone !== undefined ? sanitizePhone(String(phone)) : cand.nominee_phone,
        candId,
      ],
    });
    res.json({ ok: true });
  });

  router.delete('/dashboard/candidates/:candId', requireAuth, async (req: AuthedRequest, res) => {
    const candId = sanitizeText(req.params.candId);
    const candRes = await db.execute({
      sql: `SELECT c.*, e.organization_id FROM candidates c JOIN events e ON c.event_id = e.id WHERE c.id = ?`,
      args: [candId],
    });
    const cand = candRes.rows[0];
    const accessRole = cand ? await getEventAccessRole(String(cand.event_id), req.session) : null;
    if (!cand || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(String(cand.event_id), true);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    await db.execute({ sql: `DELETE FROM candidates WHERE id = ?`, args: [candId] });
    res.json({ ok: true });
  });

  router.post('/dashboard/events/:id/ticket-types', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const evRes = await db.execute({ sql: `SELECT * FROM events WHERE id = ?`, args: [eventId] });
    const ev = evRes.rows[0];
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (!ev || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const { name, description, price, stock, maxPerOrder, salesStart, salesEnd } = req.body || {};
    const cleanName = sanitizeText(name, 100);
    if (!cleanName) {
      res.status(400).json({ error: 'Nom du billet requis.' });
      return;
    }
    const requestedPrice = Number(price ?? 0);
    if (!Number.isFinite(requestedPrice) || requestedPrice < 0) {
      res.status(400).json({ error: 'Le prix du billet doit être un montant valide.' });
      return;
    }
    const numPrice = Math.floor(requestedPrice);
    if (numPrice > 0 && numPrice < 100) {
      res.status(400).json({ error: 'Un billet payant coûte au moins 100 FCFA (ou 0 pour un billet gratuit).' });
      return;
    }
    const requestedStock = Number(stock ?? 50);
    const requestedMax = Number(maxPerOrder ?? 10);
    if (!Number.isInteger(requestedStock) || requestedStock < 0 || !Number.isInteger(requestedMax) || requestedMax < 1) {
      res.status(400).json({ error: 'Le stock doit être un entier positif ou nul et la limite par commande au moins égale à 1.' });
      return;
    }
    const numStock = requestedStock;
    const numMax = requestedMax;
    const salesStartDate = salesStart ? new Date(String(salesStart)) : new Date(String(ev.starts_at));
    const salesEndDate = salesEnd ? new Date(String(salesEnd)) : new Date(String(ev.ends_at));
    if (
      Number.isNaN(salesStartDate.getTime()) ||
      Number.isNaN(salesEndDate.getTime()) ||
      salesEndDate.getTime() <= salesStartDate.getTime()
    ) {
      res.status(400).json({ error: 'La période de vente doit avoir une fin postérieure à son début.' });
      return;
    }
    const id = generateId('tt');
    await db.execute({
      sql: `INSERT INTO ticket_types (id, event_id, name, description, price, stock, sold_count, sales_start, sales_end, max_per_order)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      args: [
        id,
        eventId,
        cleanName,
        sanitizeText(description, 300),
        numPrice,
        numStock,
        salesStartDate.toISOString(),
        salesEndDate.toISOString(),
        numMax,
      ],
    });
    res.status(201).json({ ok: true, id });
  });

  router.put('/dashboard/ticket-types/:ttId', requireAuth, async (req: AuthedRequest, res) => {
    const ttId = sanitizeText(req.params.ttId);
    const ttRes = await db.execute({
      sql: `SELECT tt.*, e.organization_id FROM ticket_types tt JOIN events e ON tt.event_id = e.id WHERE tt.id = ?`,
      args: [ttId],
    });
    const tt = ttRes.rows[0];
    const accessRole = tt ? await getEventAccessRole(String(tt.event_id), req.session) : null;
    if (!tt || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(String(tt.event_id));
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const { name, description, price, stock, maxPerOrder, salesStart, salesEnd } = req.body || {};
    const requestedPrice = price !== undefined ? Number(price) : Number(tt.price);
    if (!Number.isFinite(requestedPrice) || requestedPrice < 0) {
      res.status(400).json({ error: 'Le prix du billet doit être un montant valide.' });
      return;
    }
    const numPrice = Math.floor(requestedPrice);
    if (numPrice > 0 && numPrice < 100) {
      res.status(400).json({ error: 'Un billet payant coûte au moins 100 FCFA (ou 0 pour un billet gratuit).' });
      return;
    }
    await db.execute({
      sql: `UPDATE ticket_types SET name = ?, description = ?, price = ?, stock = ?, max_per_order = ?, sales_start = ?, sales_end = ? WHERE id = ?`,
      args: [
        sanitizeText(name, 100) || tt.name,
        description !== undefined ? sanitizeText(description, 300) : tt.description,
        numPrice,
        stock !== undefined ? Math.max(Number(tt.sold_count), Math.floor(Number(stock))) : tt.stock,
        maxPerOrder !== undefined ? Math.max(1, Math.floor(Number(maxPerOrder))) : Number(tt.max_per_order ?? 10),
        salesStart ? new Date(String(salesStart)).toISOString() : tt.sales_start,
        salesEnd ? new Date(String(salesEnd)).toISOString() : tt.sales_end,
        ttId,
      ],
    });
    res.json({ ok: true });
  });

  router.delete('/dashboard/ticket-types/:ttId', requireAuth, async (req: AuthedRequest, res) => {
    const ttId = sanitizeText(req.params.ttId);
    const ttRes = await db.execute({
      sql: `SELECT tt.*, e.organization_id FROM ticket_types tt JOIN events e ON tt.event_id = e.id WHERE tt.id = ?`,
      args: [ttId],
    });
    const tt = ttRes.rows[0];
    const accessRole = tt ? await getEventAccessRole(String(tt.event_id), req.session) : null;
    if (!tt || (accessRole !== 'owner' && accessRole !== 'gestionnaire')) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(String(tt.event_id));
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    if (Number(tt.sold_count) > 0) {
      res.status(400).json({ error: 'Impossible de supprimer un billet déjà vendu.' });
      return;
    }
    await db.execute({ sql: `DELETE FROM ticket_types WHERE id = ?`, args: [ttId] });
    res.json({ ok: true });
  });

  // Bulk CSV candidate import
  router.post('/dashboard/events/:id/candidates/import', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (accessRole !== 'owner' && accessRole !== 'gestionnaire') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId, true);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const { csvText, categoryId } = req.body || {};
    if (!csvText || !categoryId) {
      res.status(400).json({ error: 'Contenu CSV et catégorie requis.' });
      return;
    }
    const lines = String(csvText)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let imported = 0;
    for (const line of lines) {
      const [num, name, bio, phone] = line.split(',').map((s) => s.trim());
      if (!name || name.toLowerCase() === 'nom') continue;
      const initials = name
        .split(' ')
        .map((p) => p[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase();
      await db.execute({
        sql: `INSERT INTO candidates (id, event_id, category_id, number, name, bio, photo, video_url, slug, nominee_code, nominee_phone, jury_score, stage, active)
              VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 0, 'finale', 1)`,
        args: [
          generateId('cand'),
          eventId,
          categoryId,
          num || String(imported + 10),
          name.slice(0, 120),
          (bio || '').slice(0, 500),
          `svg:${initials}`,
          `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${generateId().slice(0, 3)}`,
          `VL-${generateId().slice(0, 4).toUpperCase()}`,
          sanitizePhone(phone || ''),
        ],
      });
      imported += 1;
    }
    res.json({ ok: true, imported });
  });

  // Anti-fraud: flag or cancel suspicious votes with audit log
  router.post('/dashboard/votes/:voteId/cancel', requireAuth, async (req: AuthedRequest, res) => {
    const voteId = sanitizeText(req.params.voteId);
    const vRes = await db.execute({
      sql: `SELECT v.id, e.organization_id FROM votes v JOIN events e ON v.event_id = e.id WHERE v.id = ?`,
      args: [voteId],
    });
    const row = vRes.rows[0];
    if (!row || (req.session?.role !== 'super_admin' && row.organization_id !== req.session?.orgId)) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const { reason } = req.body || {};
    await db.execute({ sql: `UPDATE votes SET cancelled = 1, flagged = 1 WHERE id = ?`, args: [voteId] });
    await logAudit(req.session!.userId, 'CANCEL_SUSPICIOUS_VOTE', voteId, { reason: sanitizeText(reason, 200) });
    res.json({ ok: true });
  });

  router.post('/dashboard/events/:id/promos', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (accessRole !== 'owner' && accessRole !== 'gestionnaire') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const editBlock = await eventEditBlockReason(eventId);
    if (editBlock) {
      res.status(409).json({ error: editBlock });
      return;
    }
    const { code, discountPct, maxUses } = req.body || {};
    if (!code) {
      res.status(400).json({ error: 'Code promo requis.' });
      return;
    }
    await db.execute({
      sql: `INSERT INTO promo_codes (id, event_id, code, discount_pct, max_uses, used_count, active) VALUES (?, ?, ?, ?, ?, 0, 1)`,
      args: [generateId('prm'), eventId, sanitizeText(code, 30).toUpperCase(), Math.min(90, Math.max(1, Number(discountPct || 10))), Math.max(1, Number(maxUses || 100))],
    });
    res.status(201).json({ ok: true });
  });

  router.post('/dashboard/events/:id/sponsors', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id);
    const { name, tier, link } = req.body || {};
    const accessRole = await getEventAccessRole(eventId, req.session);
    if (accessRole !== 'owner' && accessRole !== 'gestionnaire') {
      res.status(403).json({ error: 'Vous n’êtes pas autorisé à gérer les partenaires de cet événement.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Nom du sponsor requis.' });
      return;
    }
    const cleanLink = sanitizeText(link, 200);
    if (cleanLink) {
      let parsedLink: URL;
      try {
        parsedLink = new URL(cleanLink);
      } catch {
        res.status(400).json({ error: 'Saisissez une adresse de site web valide.' });
        return;
      }
      if (!['http:', 'https:'].includes(parsedLink.protocol)) {
        res.status(400).json({ error: 'Le site web doit commencer par http:// ou https://.' });
        return;
      }
    }
    const cleanName = sanitizeText(name, 80);
    const logoText = cleanName
      .split(' ')
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
    await db.execute({
      sql: `INSERT INTO sponsors (id, event_id, name, logo_text, link, tier) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [generateId('sp'), eventId, cleanName, logoText, cleanLink, sanitizeText(tier, 60) || 'Partenaire'],
    });
    res.status(201).json({ ok: true });
  });

  // Ticket lookup never validates entry; validation is a separate atomic operation.
  router.post('/dashboard/tickets/scan', requireAuth, async (req: AuthedRequest, res) => {
    const rawInput = sanitizeText(req.body?.code, 160);
    const requestedEventId = sanitizeText(req.body?.eventId, 100);
    if (!rawInput) {
      res.status(400).json({ valid: false, status: 'invalid', message: 'Code billet vide.' });
      return;
    }
    if (!requestedEventId) {
      res.status(400).json({ valid: false, status: 'invalid', message: 'Choisissez une billetterie avant de scanner.' });
      return;
    }

    let code = rawInput;
    let qrSig = '';
    if (rawInput.startsWith('VLQR:')) {
      const parts = rawInput.split(':');
      code = parts[1] || '';
      qrSig = parts[2] || '';
    }

    if (!(await getEventAccessRole(requestedEventId, req.session))) {
      res.status(403).json({ valid: false, status: 'forbidden', message: 'Vous n’êtes pas autorisé à consulter cette billetterie.' });
      return;
    }
    const tktRes = await db.execute({
      sql: `SELECT t.*, e.title as event_title, tt.name as ticket_type_name, o.paid_at,
                   scanner.name AS scanned_by_name
            FROM tickets t
            JOIN events e ON t.event_id = e.id
            JOIN ticket_types tt ON t.ticket_type_id = tt.id
            LEFT JOIN orders o ON o.id = t.order_id
            LEFT JOIN users scanner ON scanner.id = t.scanned_by
            WHERE UPPER(t.code) = UPPER(?)`,
      args: [code],
    });
    const t = tktRes.rows[0];
    if (!t) {
      res.json({ valid: false, status: 'invalid', message: 'Billet introuvable ou code non reconnu.' });
      return;
    }
    if (String(t.event_id) !== requestedEventId) {
      res.status(400).json({ valid: false, status: 'invalid', message: 'Ce billet ne correspond pas à la billetterie sélectionnée.' });
      return;
    }

    const sigOk = verifyTicketSignature(String(t.code), String(t.event_id), qrSig || String(t.signature));
    if (!sigOk) {
      res.json({ valid: false, status: 'invalid', message: 'La signature de ce billet est invalide.' });
      return;
    }

    const status = String(t.status);
    res.json({
      valid: status === 'valid',
      status,
      usedAt: t.used_at ? String(t.used_at) : null,
      usedBy: t.scanned_by_name ? String(t.scanned_by_name) : null,
      message: status === 'used'
        ? `Déjà utilisé le ${new Date(String(t.used_at)).toLocaleString('fr-FR')}${t.scanned_by_name ? ` par ${String(t.scanned_by_name)}` : ''}.`
        : status === 'cancelled' ? 'Ce billet a été annulé.' : 'Billet valide. Confirmez l’entrée pour le valider.',
      ticket: {
        code: String(t.code),
        buyerName: String(t.buyer_name || ''),
        buyerPhone: String(t.buyer_phone || ''),
        buyerEmail: String(t.buyer_email || ''),
        ticketTypeName: String(t.ticket_type_name),
        eventTitle: String(t.event_title),
        paidAt: t.paid_at ? String(t.paid_at) : null,
      },
    });
  });

  router.get('/dashboard/scanner/events/:id/tickets/search', requireAuth, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const query = sanitizeText(req.query.q, 80).replace(/[%_]/g, '').trim();
    if (!(await getEventAccessRole(eventId, req.session))) {
      res.status(403).json({ error: 'Vous n’êtes pas autorisé à rechercher dans cette billetterie.' });
      return;
    }
    if (query.length < 2) {
      res.json({ tickets: [] });
      return;
    }
    const rows = await db.execute({
      sql: `SELECT t.id, t.code, t.buyer_name, t.buyer_phone, t.buyer_email, t.status, t.used_at,
                   tt.name AS ticket_type_name, o.paid_at, scanner.name AS scanned_by_name
            FROM tickets t
            JOIN ticket_types tt ON tt.id = t.ticket_type_id
            LEFT JOIN orders o ON o.id = t.order_id
            LEFT JOIN users scanner ON scanner.id = t.scanned_by
            WHERE t.event_id = ? AND (t.code LIKE ? OR t.buyer_name LIKE ? OR t.buyer_phone LIKE ?)
            ORDER BY CASE WHEN t.status = 'valid' THEN 0 ELSE 1 END, t.created_at DESC LIMIT 10`,
      args: [eventId, `%${query}%`, `%${query}%`, `%${query}%`],
    });
    res.json({
      tickets: rows.rows.map((ticket) => ({
        id: String(ticket.id),
        code: String(ticket.code),
        buyerName: String(ticket.buyer_name || ''),
        buyerPhone: String(ticket.buyer_phone || ''),
        buyerEmail: String(ticket.buyer_email || ''),
        status: String(ticket.status),
        usedAt: ticket.used_at ? String(ticket.used_at) : null,
        usedBy: ticket.scanned_by_name ? String(ticket.scanned_by_name) : null,
        ticketTypeName: String(ticket.ticket_type_name || ''),
        paidAt: ticket.paid_at ? String(ticket.paid_at) : null,
      })),
    });
  });

  router.post('/dashboard/tickets/validate', requireAuth, async (req: AuthedRequest, res) => {
    const rawCode = sanitizeText(req.body?.code, 160);
    const eventId = sanitizeText(req.body?.eventId, 100);
    const code = rawCode.startsWith('VLQR:') ? rawCode.split(':')[1] || '' : rawCode;
    const qrSig = rawCode.startsWith('VLQR:') ? rawCode.split(':')[2] || '' : '';
    if (!code || !eventId || !(await getEventAccessRole(eventId, req.session))) {
      res.status(403).json({ valid: false, status: 'forbidden', message: 'Billet ou événement non autorisé.' });
      return;
    }
    const ticketResult = await db.execute({
      sql: `SELECT t.id, t.code, t.event_id, t.signature, t.status, t.used_at, t.buyer_name,
                   t.buyer_phone, t.buyer_email, t.ticket_type_id, e.title AS event_title,
                   tt.name AS ticket_type_name
            FROM tickets t JOIN events e ON e.id = t.event_id
            JOIN ticket_types tt ON tt.id = t.ticket_type_id
            WHERE UPPER(t.code) = UPPER(?) AND t.event_id = ?`,
      args: [code, eventId],
    });
    const ticket = ticketResult.rows[0];
    if (!ticket || !verifyTicketSignature(String(ticket.code), eventId, qrSig || String(ticket.signature))) {
      res.json({ valid: false, status: 'invalid', message: 'Billet introuvable ou code non reconnu.' });
      return;
    }
    if (String(ticket.status) === 'cancelled') {
      res.json({ valid: false, status: 'cancelled', message: 'Ce billet a été annulé.' });
      return;
    }
    const now = new Date().toISOString();
    const updated = await db.execute({
      sql: `UPDATE tickets SET status = 'used', used_at = ?, scanned_by = ?
            WHERE id = ? AND event_id = ? AND status = 'valid'`,
      args: [now, req.session!.userId, ticket.id, eventId],
    });
    if (updated.rowsAffected !== 1) {
      const current = await db.execute({
        sql: `SELECT t.status, t.used_at, u.name AS scanned_by_name
              FROM tickets t LEFT JOIN users u ON u.id = t.scanned_by WHERE t.id = ?`,
        args: [ticket.id],
      });
      const usedAt = current.rows[0]?.used_at ? String(current.rows[0].used_at) : null;
      const scannerName = current.rows[0]?.scanned_by_name ? String(current.rows[0].scanned_by_name) : null;
      res.json({
        valid: false,
        status: String(current.rows[0]?.status || 'invalid'),
        usedAt,
        usedBy: scannerName,
        message: usedAt
          ? `Déjà utilisé le ${new Date(usedAt).toLocaleString('fr-FR')}${scannerName ? ` par ${scannerName}` : ''}.`
          : 'Ce billet ne peut plus être validé.',
      });
      return;
    }
    await logAudit(req.session!.userId, 'SCAN_TICKET_ENTRY', String(ticket.code), { eventId });
    const scanner = await db.execute({ sql: 'SELECT name FROM users WHERE id = ?', args: [req.session!.userId] });
    res.json({
      valid: true,
      status: 'validated',
      usedAt: now,
      usedBy: String(scanner.rows[0]?.name || req.session!.userId),
      message: 'Entrée validée.',
    });
  });

  // Finances & Payouts (plan & commission visible HERE ONLY + admin)
  router.get('/dashboard/finances', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.status(400).json({ error: 'Organisation requise.' });
      return;
    }

    await reconcilePendingSasPayOrders();

    const [orgRes, ledgerRes, payoutsRes, totals, paidOut, eligibleBalance] = await Promise.all([
      db.execute({
        sql: `SELECT o.*, p.name as plan_name, p.commission_bp, p.fixed_fee, p.options_json
              FROM organizations o JOIN plans p ON o.plan_id = p.id WHERE o.id = ?`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT l.*, o.type as order_type, o.payment_method, e.title as event_title,
                     CASE WHEN l.payment_provider = 'saspay'
                       THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END AS customer_paid_amount
            FROM transactions_ledger l
            JOIN orders o ON l.order_id = o.id
            JOIN events e ON o.event_id = e.id
            WHERE l.organization_id = ?
            ORDER BY l.created_at DESC LIMIT 50`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT * FROM payouts WHERE organization_id = ? ORDER BY requested_at DESC`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT COALESCE(SUM(CASE WHEN l.payment_provider = 'saspay'
                     THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END), 0) as gross,
                   COALESCE(SUM(payment_fee), 0) as payment_fee,
                   COALESCE(SUM(l.platform_commission), 0) as commission,
                   COALESCE(SUM(l.organizer_net), 0) as net
            FROM transactions_ledger l
            JOIN orders o ON o.id = l.order_id
            WHERE l.organization_id = ?`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT COALESCE(SUM(amount), 0) as total,
                     COALESCE(SUM(commission_amount), 0) as commissions,
                     COALESCE(SUM(vote_amount), 0) as vote_amount,
                     COALESCE(SUM(ticket_amount), 0) as ticket_amount,
                     COALESCE(SUM(donation_amount), 0) as donation_amount
              FROM payouts WHERE organization_id = ? AND status IN ('paid', 'pending', 'approved')`,
        args: [orgId],
      }),
      db.execute({
        sql: `SELECT o.type, COALESCE(SUM(l.organizer_net), 0) as total
              FROM transactions_ledger l
              JOIN orders o ON o.id = l.order_id
              JOIN events e ON e.id = o.event_id
              WHERE l.organization_id = ?
                AND (e.status IN ('ended', 'closed')
                  OR (e.status IN ('live', 'upcoming') AND datetime(e.ends_at) <= datetime(?)))
              GROUP BY o.type`,
        args: [orgId, new Date().toISOString()],
      }),
    ]);

    const netTotal = Number(totals.rows[0]?.net ?? 0);
    const availableVoteBalance = Math.max(
      0,
      Number(eligibleBalance.rows.find((row) => row.type === 'vote')?.total || 0) -
        Number(paidOut.rows[0]?.vote_amount || 0),
    );
    const availableTicketBalance = Math.max(
      0,
      Number(eligibleBalance.rows.find((row) => row.type === 'ticket')?.total || 0) -
        Number(paidOut.rows[0]?.ticket_amount || 0),
    );
    const availableDonationBalance = Math.max(
      0,
      Number(eligibleBalance.rows.find((row) => row.type === 'donation')?.total || 0) -
        Number(paidOut.rows[0]?.donation_amount || 0),
    );

    res.json({
      organization: orgRes.rows[0]
        ? { ...orgRes.rows[0], commission_bp: PLATFORM_COMMISSION_BPS }
        : orgRes.rows[0],
      summary: {
        gross: Number(totals.rows[0]?.gross ?? 0),
        paymentFee: Number(totals.rows[0]?.payment_fee ?? 0),
        commission: Number(totals.rows[0]?.commission ?? 0),
        commissionPaid: Number(totals.rows[0]?.commission ?? 0),
        net: netTotal,
        availableBalance: Math.max(0, availableVoteBalance + availableTicketBalance + availableDonationBalance),
        availableVoteBalance,
        availableTicketBalance,
        availableDonationBalance,
        voteCommissionPercent: VOTE_COMMISSION_PERCENT,
        ticketCommissionPercent: TICKET_COMMISSION_PERCENT,
        donationCommissionPercent: DONATION_COMMISSION_PERCENT,
      },
      ledger: ledgerRes.rows,
      payouts: payoutsRes.rows,
    });
  });

  router.post('/dashboard/payouts', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.status(400).json({ error: 'Organisation requise.' });
      return;
    }
    const { amount, method, accountDetails, country, accountHolder } = req.body || {};
    const reqAmount = Number(amount);
    if (!Number.isSafeInteger(reqAmount) || reqAmount < 5000) {
      res.status(400).json({ error: 'Saisissez un montant valide d’au moins 5 000 FCFA.' });
      return;
    }

    const countryCode = sanitizeText(country, 2).toUpperCase();
    const payoutCountry = DEFAULT_COUNTRIES.find((item) => item.active && item.code === countryCode);
    const payoutMethod = sanitizeText(method, 40);
    const phone = sanitizeText(accountDetails, 40);
    const holder = sanitizeText(accountHolder, 120);
    if (!payoutCountry || !payoutCountry.operators.some((operator) => operator.id === payoutMethod)) {
      res.status(400).json({ error: 'Choisissez un pays et un opérateur de paiement disponibles.' });
      return;
    }
    if (!/^\+?[0-9][0-9 ()-]{6,20}$/.test(phone)) {
      res.status(400).json({ error: 'Saisissez un numéro de téléphone valide pour le retrait.' });
      return;
    }
    if (!holder) {
      res.status(400).json({ error: 'Le nom du titulaire du numéro est obligatoire.' });
      return;
    }

    const transaction = await db.transaction('write');
    let payoutId = '';
    let commissionAmount = 0;
    let netAmount = 0;
    try {
      const orgRes = await transaction.execute({
        sql: `SELECT kyc_status FROM organizations WHERE id = ?`,
        args: [orgId],
      });
      if (orgRes.rows[0]?.kyc_status !== 'verified') {
        await transaction.rollback();
        res.status(403).json({ error: 'Votre compte organisateur doit être validé avant de demander un retrait.' });
        return;
      }

      const eligibleRes = await transaction.execute({
        sql: `SELECT o.type, COALESCE(SUM(l.organizer_net), 0) as amount
              FROM transactions_ledger l
              JOIN orders o ON o.id = l.order_id
              JOIN events e ON e.id = o.event_id
              WHERE l.organization_id = ?
              AND (e.status IN ('ended', 'closed')
                OR (e.status IN ('live', 'upcoming') AND datetime(e.ends_at) <= datetime(?)))
              GROUP BY o.type`,
        args: [orgId, new Date().toISOString()],
      });
      const withdrawnRes = await transaction.execute({
        sql: `SELECT COALESCE(SUM(vote_amount), 0) as vote_amount,
                     COALESCE(SUM(ticket_amount), 0) as ticket_amount,
                     COALESCE(SUM(donation_amount), 0) as donation_amount
              FROM payouts WHERE organization_id = ? AND status IN ('paid', 'pending', 'approved')`,
        args: [orgId],
      });
      const voteBalance = Math.max(
        0,
        Number(eligibleRes.rows.find((row) => row.type === 'vote')?.amount ?? 0) -
          Number(withdrawnRes.rows[0]?.vote_amount ?? 0),
      );
      const ticketBalance = Math.max(
        0,
        Number(eligibleRes.rows.find((row) => row.type === 'ticket')?.amount ?? 0) -
          Number(withdrawnRes.rows[0]?.ticket_amount ?? 0),
      );
      const donationBalance = Math.max(
        0,
        Number(eligibleRes.rows.find((row) => row.type === 'donation')?.amount ?? 0) -
          Number(withdrawnRes.rows[0]?.donation_amount ?? 0),
      );
      const available = voteBalance + ticketBalance + donationBalance;
      if (reqAmount > available) {
        await transaction.rollback();
        res.status(400).json({ error: `Solde disponible insuffisant (${available} XOF). Les revenus deviennent retirables après la clôture de l’événement.` });
        return;
      }

      const payoutAmounts = calculatePayoutAmounts(
        reqAmount,
        voteBalance,
        ticketBalance,
        donationBalance,
        VOTE_COMMISSION_PERCENT,
        TICKET_COMMISSION_PERCENT,
        DONATION_COMMISSION_PERCENT,
      );
      const { voteAmount, ticketAmount, donationAmount } = payoutAmounts;
      commissionAmount = payoutAmounts.commissionAmount;
      netAmount = payoutAmounts.netAmount;
      payoutId = generateId('pay');
      const now = new Date().toISOString();
      await transaction.execute({
        sql: `INSERT INTO payouts
                (id, organization_id, amount, currency, status, method, account_details, payout_country,
                 account_holder, vote_amount, ticket_amount, donation_amount, commission_amount,
                 commission_calculated, net_amount, reference, requested_at, paid_at)
              VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '', ?, NULL)`,
        args: [
          payoutId,
          orgId,
          reqAmount,
          payoutCountry.currency,
          payoutMethod,
          phone,
          countryCode,
          holder,
          voteAmount,
          ticketAmount,
          donationAmount,
          commissionAmount,
          netAmount,
          now,
        ],
      });
      await transaction.execute({
        sql: `UPDATE organizations
              SET payout_method = ?, payout_account = ?, payout_country = ?, payout_holder_name = ?
              WHERE id = ?`,
        args: [payoutMethod, phone, countryCode, holder, orgId],
      });
      await transaction.execute({
        sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at)
              VALUES (?, ?, 'REQUEST_PAYOUT', ?, ?, ?)`,
        args: [
          generateId('aud'),
          req.session!.userId,
          payoutId,
          JSON.stringify({ amount: reqAmount, commissionAmount, netAmount }),
          now,
        ],
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    const payoutAdminMessage =
      `Nouvelle demande de retrait manuel : ${netAmount} ${payoutCountry.currency} à régler dans le tableau de bord SasPay, puis enregistrer la référence de paiement.`;
    await notifyAdmins({
      type: 'payout_requested',
      title: 'Nouvelle demande de retrait',
      message: payoutAdminMessage,
      link: '/admin',
    }).catch((error: unknown) => console.error('Could not notify admins about payout request:', error));

    res.status(201).json({ ok: true, id: payoutId, commissionAmount, netAmount });
  });

  router.get('/dashboard/team', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.json({ members: [] });
      return;
    }
    const members = (
      await db.execute({
        sql: `SELECT u.id, u.name, u.email, om.role FROM organization_members om JOIN users u ON om.user_id = u.id WHERE om.organization_id = ?`,
        args: [orgId],
      })
    ).rows;
    res.json({ members });
  });

  router.post('/dashboard/team', requireAuth, async (req: AuthedRequest, res) => {
    const orgId = req.session?.orgId;
    if (!orgId) {
      res.status(400).json({ error: 'Organisation requise.' });
      return;
    }
    const { email, name, role } = req.body || {};
    const cleanEmail = sanitizeText(email, 120).toLowerCase();
    const validRole = ['owner', 'manager', 'scanner', 'viewer'].includes(role) ? role : 'viewer';
    if (!cleanEmail.includes('@')) {
      res.status(400).json({ error: 'E-mail invalide.' });
      return;
    }
    let userRow = (await db.execute({ sql: `SELECT id FROM users WHERE email = ?`, args: [cleanEmail] })).rows[0];
    if (!userRow) {
      const uid = generateId('usr');
      await db.execute({
        sql: `INSERT INTO users (id, email, phone, name, password_hash, platform_role, status, created_at) VALUES (?, ?, '', ?, ?, 'organizer', 'pending', ?)`,
        args: [uid, cleanEmail, sanitizeText(name, 80) || cleanEmail.split('@')[0], hashPassword(generateId('tmp')), new Date().toISOString()],
      });
      userRow = { id: uid } as never;
    }
    await db.execute({
      sql: `INSERT OR REPLACE INTO organization_members (organization_id, user_id, role) VALUES (?, ?, ?)`,
      args: [orgId, userRow.id, validRole],
    });
    await logAudit(req.session!.userId, 'INVITE_TEAM_MEMBER', cleanEmail, { role: validRole });
    res.status(201).json({ ok: true });
  });

  router.put('/dashboard/account', requireAuth, async (req: AuthedRequest, res) => {
    const { name, payoutMethod, payoutAccount, payoutCountry, payoutHolderName, twoFactorEnabled } = req.body || {};
    if (name) {
      await db.execute({
        sql: `UPDATE users SET name = ?, two_factor_enabled = ? WHERE id = ?`,
        args: [sanitizeText(name, 100), twoFactorEnabled ? 1 : 0, req.session!.userId],
      });
    } else if (twoFactorEnabled !== undefined) {
      await db.execute({
        sql: `UPDATE users SET two_factor_enabled = ? WHERE id = ?`,
        args: [twoFactorEnabled ? 1 : 0, req.session!.userId],
      });
    }
    if (req.session?.orgId && (payoutMethod || payoutAccount || payoutCountry || payoutHolderName)) {
      const countryCode = sanitizeText(payoutCountry, 2).toUpperCase();
      const payoutRegion = DEFAULT_COUNTRIES.find((item) => item.active && item.code === countryCode);
      const method = sanitizeText(payoutMethod, 40);
      if (payoutRegion && method && !payoutRegion.operators.some((operator) => operator.id === method)) {
        res.status(400).json({ error: 'Cet opérateur de paiement n’est pas disponible dans le pays choisi.' });
        return;
      }
      await db.execute({
        sql: `UPDATE organizations
              SET payout_method = COALESCE(NULLIF(?, ''), payout_method),
                  payout_account = COALESCE(NULLIF(?, ''), payout_account),
                  payout_country = COALESCE(NULLIF(?, ''), payout_country),
                  payout_holder_name = COALESCE(NULLIF(?, ''), payout_holder_name)
              WHERE id = ?`,
        args: [
          method,
          sanitizeText(payoutAccount, 40),
          payoutRegion ? countryCode : '',
          sanitizeText(payoutHolderName, 120),
          req.session.orgId,
        ],
      });
    }
    res.json({ ok: true });
  });

  router.put('/dashboard/profile', requireAuth, async (req: AuthedRequest, res) => {
    const firstName = sanitizeText(req.body?.firstName, 60);
    const lastName = sanitizeText(req.body?.lastName, 60);
    const combinedName = sanitizeText([firstName, lastName].filter(Boolean).join(' ') || req.body?.name, 120);
    const phone = sanitizePhone(String(req.body?.phone || ''));
    const country = sanitizeText(req.body?.country, 4) || 'BJ';

    if (!combinedName) {
      res.status(400).json({ error: 'Le nom complet est requis.' });
      return;
    }

    await db.execute({
      sql: `UPDATE users SET name = ?, phone = ?, country = ? WHERE id = ?`,
      args: [combinedName, phone, country, req.session!.userId],
    });

    if (req.session?.orgId) {
      await db.execute({
        sql: `UPDATE organizations SET country = ? WHERE id = ?`,
        args: [country, req.session.orgId],
      });
    }

    const updatedUser = (
      await db.execute({
        sql: `SELECT id, email, phone, name, COALESCE(country, 'BJ') as country, platform_role, two_factor_enabled FROM users WHERE id = ?`,
        args: [req.session!.userId],
      })
    ).rows[0];

    await logAudit(req.session!.userId, 'UPDATE_PROFILE', req.session!.userId, { country });
    res.json({ ok: true, user: updatedUser });
  });

  router.put('/dashboard/password', requireAuth, async (req: AuthedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!currentPassword || !newPassword || !confirmPassword) {
      res.status(400).json({ error: 'Tous les champs de mot de passe sont obligatoires.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Les nouveaux mots de passe ne correspondent pas.' });
      return;
    }

    const userRes = await db.execute({
      sql: `SELECT id, password_hash FROM users WHERE id = ?`,
      args: [req.session!.userId],
    });
    const user = userRes.rows[0];
    if (!user || !verifyPassword(currentPassword, String(user.password_hash))) {
      res.status(401).json({ error: 'Le mot de passe actuel est incorrect.' });
      return;
    }

    await db.execute({
      sql: `UPDATE users SET password_hash = ? WHERE id = ?`,
      args: [hashPassword(newPassword), req.session!.userId],
    });

    await logAudit(req.session!.userId, 'CHANGE_PASSWORD', req.session!.userId, {});
    res.json({ ok: true });
  });

  router.get('/dashboard/kyc', requireAuth, async (req: AuthedRequest, res) => {
    if (req.session?.role !== 'organizer' || !req.session.orgId) {
      res.status(403).json({ error: 'Une organisation est requise pour consulter le statut KYC.' });
      return;
    }
    const request = await db.execute({
      sql: `SELECT id, status, document_type AS documentType, full_name AS fullName, country, phone,
                   rejection_reason AS rejectionReason, requested_at AS requestedAt, decided_at AS decidedAt
            FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
      args: [req.session!.userId],
    });
    res.json({ request: request.rows[0] || null });
  });

  router.post('/dashboard/kyc', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    if (session.role !== 'organizer' || !session.orgId) {
      res.status(403).json({ error: 'Une organisation est requise pour déposer une demande KYC.' });
      return;
    }

    const body = req.body || {};
    const documentType = sanitizeText(body.documentType, 80);
    const fullName = sanitizeText(body.fullName, 120);
    const country = sanitizeText(body.country, 4).toUpperCase();
    const phone = sanitizePhone(String(body.phone || ''));
    const rectoKey = sanitizeText(body.rectoKey, 240);
    const versoKey = sanitizeText(body.versoKey, 240);
    const selfieKey = sanitizeText(body.selfieKey, 240);
    const proofKey = sanitizeText(body.proofKey, 240);
    const supportedDocumentTypes = [
      "Carte nationale d'identité",
      'Passeport',
      'Permis de conduire',
    ];
    const entityType = sanitizeText(body.entityType, 20);
    const birthDate = sanitizeText(body.birthDate, 10);
    const validBirthDate =
      !birthDate ||
      (/^\d{4}-\d{2}-\d{2}$/.test(birthDate) &&
        !Number.isNaN(Date.parse(`${birthDate}T00:00:00Z`)) &&
        new Date(`${birthDate}T00:00:00Z`).toISOString().slice(0, 10) === birthDate);
    const availableCountries = await getSetting('countries', DEFAULT_COUNTRIES);

    if (
      !fullName ||
      fullName.length < 2 ||
      !supportedDocumentTypes.includes(documentType) ||
      !['particulier', 'entreprise', 'association'].includes(entityType) ||
      !validBirthDate ||
      !availableCountries.some((entry) => entry.code === country && entry.active) ||
      phone.length < 7 ||
      !isOwnedKycObjectKey(rectoKey, session.userId) ||
      !isOwnedKycObjectKey(versoKey, session.userId) ||
      !isOwnedKycObjectKey(selfieKey, session.userId) ||
      (proofKey && !isOwnedKycObjectKey(proofKey, session.userId))
    ) {
      res.status(400).json({ error: 'Renseignez une identité valide et téléversez les documents requis.' });
      return;
    }

    const existing = await db.execute({
      sql: `SELECT status FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
      args: [session.userId],
    });
    if (existing.rows[0]?.status === 'en_attente' || existing.rows[0]?.status === 'approuvé') {
      res.status(409).json({ error: 'Une demande est déjà en cours ou votre identité est déjà approuvée.' });
      return;
    }

    const keys = [rectoKey, versoKey, selfieKey, ...(proofKey ? [proofKey] : [])];
    const existingObjects = await Promise.all(keys.map((key) => privateR2ObjectExists(key)));
    if (existingObjects.some((exists) => !exists)) {
      res.status(400).json({ error: 'Un document téléversé est introuvable. Veuillez le sélectionner à nouveau.' });
      return;
    }

    const now = new Date().toISOString();
    const requestId = generateId('kyc');
    const kycData = {
      entityType,
      idType: documentType,
      birthDate,
      fullName,
      country,
      phone,
      submittedAt: now,
      city: sanitizeText(body.city, 80),
      address: sanitizeText(body.address, 180),
      network: sanitizeText(body.network, 40) || 'wave',
      payoutNumber: sanitizePhone(String(body.payoutNumber || phone)),
      holderName: sanitizeText(body.holderName, 120) || fullName,
    };

    const transaction = await db.transaction('write');
    try {
      const latestRequest = await transaction.execute({
        sql: `SELECT status FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 1`,
        args: [session.userId],
      });
      if (latestRequest.rows[0]?.status === 'en_attente' || latestRequest.rows[0]?.status === 'approuvé') {
        await transaction.rollback();
        res.status(409).json({ error: 'Une demande est déjà en cours ou votre identité est déjà approuvée.' });
        return;
      }

      await transaction.batch(
        [
          {
            sql: `INSERT INTO kyc_requests
                  (id, user_id, status, document_type, full_name, country, phone, recto_key, verso_key, selfie_key, proof_key, rejection_reason, requested_at)
                  VALUES (?, ?, 'en_attente', ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
            args: [
              requestId,
              session.userId,
              documentType,
              fullName,
              country,
              phone,
              rectoKey,
              versoKey,
              selfieKey,
              proofKey || null,
              now,
            ],
          },
          {
            sql: `UPDATE organizations SET kyc_status = 'pending', kyc_data_json = ?, payout_method = ?, payout_account = ? WHERE id = ?`,
            args: [JSON.stringify(kycData), kycData.network, kycData.payoutNumber, session.orgId],
          },
          {
            sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at)
                  VALUES (?, ?, 'SUBMIT_KYC', ?, ?, ?)`,
            args: [generateId('aud'), session.userId, requestId, JSON.stringify({ country, documentType }), now],
          },
        ],
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
    await notifyAdmins({
      type: 'kyc_requested',
      title: 'Nouvelle demande KYC',
      message: `Une demande KYC (${documentType}) a été soumise par ${fullName}.`,
      link: `/admin/kyc/${requestId}`,
    }).catch((error: unknown) => console.error('Could not notify admins about KYC submission:', error));
    res.status(201).json({ ok: true, requestId, status: 'en_attente' });
  });

  // ================= SUPER ADMIN (/api/admin/*) =================
  router.get('/admin/kyc', requireSuperAdmin, async (req, res) => {
    const status = sanitizeText(req.query.status, 20);
    if (status && !['en_attente', 'approuvé', 'refusé'].includes(status)) {
      res.status(400).json({ error: 'Filtre KYC invalide.' });
      return;
    }
    const args = status ? [status] : [];
    const where = status ? 'WHERE kr.status = ?' : '';
    const result = await db.execute({
      sql: `SELECT kr.id, kr.status, kr.document_type, kr.full_name, kr.country, kr.phone,
                   kr.rejection_reason, kr.requested_at, kr.decided_at,
                   u.email, o.name AS organization_name
            FROM kyc_requests kr
            JOIN users u ON u.id = kr.user_id
            LEFT JOIN organization_members om ON om.user_id = u.id AND om.role = 'owner'
            LEFT JOIN organizations o ON o.id = om.organization_id
            ${where}
            ORDER BY CASE kr.status WHEN 'en_attente' THEN 0 ELSE 1 END, kr.requested_at DESC
            LIMIT 200`,
      args,
    });
    res.json({ requests: result.rows });
  });

  router.get('/admin/kyc/pending-count', requireSuperAdmin, async (_req, res) => {
    const result = await db.execute(
      `SELECT COUNT(*) AS count FROM kyc_requests WHERE status = 'en_attente'`,
    );
    res.json({ count: Number(result.rows[0]?.count ?? 0) });
  });

  router.get('/admin/kyc/:id/documents/:type', requireSuperAdmin, async (req, res) => {
    const requestId = sanitizeText(req.params.id, 100);
    const documentColumns: Record<string, string> = {
      recto: 'recto_key',
      verso: 'verso_key',
      selfie: 'selfie_key',
      proof: 'proof_key',
    };
    const column = documentColumns[sanitizeText(req.params.type, 20)];
    if (!column) {
      res.status(404).json({ error: 'Document KYC introuvable.' });
      return;
    }

    const result = await db.execute({
      sql: `SELECT ${column} AS object_key FROM kyc_requests WHERE id = ?`,
      args: [requestId],
    });
    const key = result.rows[0]?.object_key;
    if (!key) {
      res.status(404).json({ error: 'Document KYC introuvable.' });
      return;
    }

    try {
      const objectKey = String(key);
      const object = await getPrivateR2ObjectMetadata(objectKey);
      if (!object) {
        res.status(404).json({ error: 'Le document référencé dans Turso est absent du bucket privé R2.' });
        return;
      }
      const contentType = object.contentType || (/\.pdf$/i.test(objectKey)
        ? 'application/pdf'
        : /\.png$/i.test(objectKey)
          ? 'image/png'
          : /\.webp$/i.test(objectKey)
            ? 'image/webp'
            : 'image/jpeg');
      const signedUrl = await signPrivateR2Object(objectKey, contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.query.format === 'json') {
        res.json({ url: signedUrl, contentType });
      } else {
        res.redirect(302, signedUrl);
      }
    } catch (error) {
      const errorName =
        typeof error === 'object' && error !== null && 'name' in error
          ? String(error.name)
          : 'R2Error';
      const statusCode =
        typeof error === 'object' && error !== null && '$metadata' in error
          ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
          : undefined;
      console.error('Failed to prepare private KYC document:', { errorName, statusCode });
      res.status(502).json({
        error: `R2 n’a pas pu préparer ce document (${errorName}${statusCode ? `, HTTP ${statusCode}` : ''}). Vérifiez la configuration du bucket privé et ses autorisations.`,
      });
    }
  });

  router.get('/admin/kyc/:id', requireSuperAdmin, async (req, res) => {
    const requestId = sanitizeText(req.params.id, 100);
    const result = await db.execute({
      sql: `SELECT kr.*, u.email,
                   (SELECT o.name FROM organization_members om
                    JOIN organizations o ON o.id = om.organization_id
                    WHERE om.user_id = u.id AND om.role = 'owner' LIMIT 1) AS organization_name
            FROM kyc_requests kr JOIN users u ON u.id = kr.user_id
            WHERE kr.id = ?`,
      args: [requestId],
    });
    const request = result.rows[0];
    if (!request) {
      res.status(404).json({ error: 'Demande KYC introuvable.' });
      return;
    }

    try {
      const documentEntries = [
        ['recto', 'Recto', request.recto_key],
        ['verso', 'Verso', request.verso_key],
        ['selfie', 'Selfie', request.selfie_key],
        ['proof', 'Justificatif complémentaire', request.proof_key],
      ] as const;
      const documents = await Promise.all(
        documentEntries
          .filter((entry): entry is (typeof documentEntries)[number] & { 2: string } => Boolean(entry[2]))
          .map(([type, label, key]) => ({
            type,
            label,
            contentType: /\.pdf$/i.test(String(key))
              ? 'application/pdf'
              : /\.png$/i.test(String(key))
                ? 'image/png'
                : /\.webp$/i.test(String(key))
                  ? 'image/webp'
                  : 'image/jpeg',
            url: `/api/admin/kyc/${encodeURIComponent(requestId)}/documents/${type}`,
          })),
      );
      const {
        recto_key: _rectoKey,
        verso_key: _versoKey,
        selfie_key: _selfieKey,
        proof_key: _proofKey,
        ...publicRequest
      } = request;
      res.json({ request: publicRequest, documents });
    } catch (error) {
      console.error('Failed to sign private KYC document links:', error);
      res.status(502).json({ error: 'Impossible de préparer les liens temporaires des pièces KYC.' });
    }
  });

  router.post('/admin/kyc/:id/decision', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const requestId = sanitizeText(req.params.id, 100);
    const decision = req.body?.status;
    const reason = sanitizeText(req.body?.reason, 1000);
    if (decision !== 'approuvé' && decision !== 'refusé') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    if (decision === 'refusé' && !reason) {
      res.status(400).json({ error: 'Le motif est obligatoire pour refuser une demande.' });
      return;
    }

    const transaction = await db.transaction('write');
    try {
      const requestResult = await transaction.execute({
        sql: `SELECT user_id, status FROM kyc_requests WHERE id = ?`,
        args: [requestId],
      });
      const request = requestResult.rows[0];
      if (!request) {
        await transaction.rollback();
        res.status(404).json({ error: 'Demande KYC introuvable.' });
        return;
      }
      if (request.status !== 'en_attente') {
        await transaction.rollback();
        res.status(409).json({ error: 'Cette demande a déjà été traitée.' });
        return;
      }

      const userId = String(request.user_id);
      const now = new Date().toISOString();
      const orgResult = await transaction.execute({
        sql: `SELECT organization_id FROM organization_members WHERE user_id = ? AND role = 'owner' LIMIT 1`,
        args: [userId],
      });
      const orgId = String(orgResult.rows[0]?.organization_id || '');
      if (!orgId) {
        await transaction.rollback();
        res.status(409).json({ error: 'Aucune organisation organisateur n’est associée à cette demande.' });
        return;
      }

      await transaction.execute({
        sql: `UPDATE kyc_requests
              SET status = ?, rejection_reason = ?, decided_at = ?, decided_by = ?
              WHERE id = ? AND status = 'en_attente'`,
        args: [decision, decision === 'refusé' ? reason : null, now, req.session!.userId, requestId],
      });
      await transaction.execute({
        sql: `UPDATE organizations SET kyc_status = ? WHERE id = ?`,
        args: [decision === 'approuvé' ? 'verified' : 'rejected', orgId],
      });
      const title = decision === 'approuvé' ? 'Identité vérifiée' : 'Demande KYC refusée';
      const message =
        decision === 'approuvé'
          ? 'Votre identité a été approuvée. Vous pouvez maintenant publier vos événements.'
          : `Votre demande KYC a été refusée : ${reason}`;
      await transaction.execute({
        sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          generateId('aud'),
          req.session!.userId,
          decision === 'approuvé' ? 'APPROVE_KYC' : 'REJECT_KYC',
          requestId,
          JSON.stringify({ userId, reason: decision === 'refusé' ? reason : undefined }),
          now,
        ],
      });
      await transaction.commit();
      await notify({
        userId,
        type: 'kyc_decision',
        title,
        message,
        link: '/dashboard/identite',
        emailMode: 'immediate',
      }).catch((error: unknown) => console.error('Could not notify the organizer about the KYC decision:', error));
      res.json({ ok: true, status: decision });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  });

  router.get('/admin/overview', requireSuperAdmin, async (_req, res) => {
    await reconcilePendingSasPayOrders();

    const [counts, financials, payoutRequests, recentDonations] = await Promise.all([
      db.execute(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users,
           (SELECT COUNT(*) FROM organizations) AS organizations,
           (SELECT COUNT(*) FROM events WHERE status = 'draft') AS events_draft,
           (SELECT COUNT(*) FROM events WHERE status IN ('live', 'upcoming')) AS events_published,
           (SELECT COUNT(*) FROM events WHERE status IN ('ended', 'closed')) AS events_closed,
           (SELECT COALESCE(SUM(quantity), 0) FROM votes WHERE cancelled = 0) AS votes,
           (SELECT COUNT(*) FROM tickets WHERE status != 'cancelled') AS tickets_sold,
           (SELECT COUNT(*) FROM donations) AS donations_received`,
      ),
      db.execute(
        `SELECT l.currency,
               COALESCE(SUM(CASE WHEN l.payment_provider = 'saspay'
                 THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END), 0) AS gross,
               COALESCE(SUM(CASE WHEN o.type = 'donation'
                 THEN CASE WHEN l.payment_provider = 'saspay'
                   THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END
                 ELSE 0 END), 0) AS donations_gross,
               COALESCE(SUM(l.platform_commission), 0) AS commission,
               COALESCE(SUM(CASE WHEN o.type = 'donation' THEN l.platform_commission ELSE 0 END), 0) AS donation_commission
         FROM transactions_ledger l
         JOIN orders o ON o.id = l.order_id
         GROUP BY l.currency
         ORDER BY l.currency`,
      ),
      db.execute({
        sql: `SELECT p.id, p.amount, p.currency, p.status, p.method, p.account_details, p.reference,
                     p.donation_amount,
                     p.commission_amount, p.net_amount, p.requested_at,
                     o.name AS organization_name
              FROM payouts p
              JOIN organizations o ON o.id = p.organization_id
              WHERE p.status IN ('pending', 'approved')
              ORDER BY p.requested_at DESC
              LIMIT 100`,
      }),
      db.execute({
              sql: `SELECT d.id, e.title AS campaign_title, d.donor_name, d.amount, d.currency, d.created_at
                    FROM donations d
                    JOIN events e ON e.id = d.event_id
                    ORDER BY d.created_at DESC
                    LIMIT 10`,
      }),
    ]);
    res.json({
      counts: counts.rows[0],
      financials: financials.rows.map((row) => ({
        ...row,
        commission: Number(row.commission),
        donationCommission: Number(row.donation_commission),
      })),
      payoutRequests: payoutRequests.rows,
      recentDonations: recentDonations.rows,
    });

    router.get('/admin/saspay-diagnostic', requireSuperAdmin, async (_req, res) => {
      const secretKey = process.env.SASPAY_SECRET_KEY?.trim() || '';
      const mode = getSasPayMode(secretKey);
      let keyFormatError = '';
      try {
        getConfiguredSasPaySecretKey(secretKey);
      } catch (error) {
        keyFormatError = error instanceof Error ? error.message : 'Clé SasPay invalide.';
      }
      const result = {
        keyPresent: Boolean(secretKey),
        mode,
        httpStatus: 0,
        errorMessage: '',
        liveWebhookSecretPresent: Boolean(process.env.SASPAY_WEBHOOK_SECRET_LIVE?.trim()),
        testWebhookSecretPresent: Boolean(process.env.SASPAY_WEBHOOK_SECRET_TEST?.trim()),
        siteUrlPresent: Boolean(process.env.NEXT_PUBLIC_SITE_URL?.trim()),
        keyFormatError,
      };
      if (!secretKey || keyFormatError) {
        res.json(result);
        return;
      }
      try {
        const response = await fetch(
          `${mode === 'test' ? 'https://sandbox-api.saspay.me/api/v1' : 'https://api.saspay.me/api/v1'}/merchant-balances/?page=1&page_size=1`,
          {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${secretKey}` },
            signal: AbortSignal.timeout(8_000),
          },
        );
        result.httpStatus = response.status;
        const text = await response.text();
        if (!response.ok) {
          let decoded: unknown = {};
          try { decoded = text ? JSON.parse(text) as unknown : {}; } catch {}
          const body = decoded && typeof decoded === 'object' ? decoded as Record<string, unknown> : {};
          const data = body.data && typeof body.data === 'object' ? body.data as Record<string, unknown> : body;
          result.errorMessage = typeof data.message === 'string' ? data.message : text.slice(0, 300);
        }
      } catch (error) {
        result.errorMessage = error instanceof Error ? error.message : 'Connexion SasPay indisponible.';
      }
      res.json(result);
    });

    router.get('/admin/saspay-paid-audit', requireSuperAdmin, async (_req, res) => {
      const result = await db.execute(`
        SELECT o.id, o.event_id, o.type, o.amount, o.currency, o.status,
               o.payment_provider, o.saspay_transaction_id, o.saspay_reference,
               o.saspay_status, o.created_at, o.paid_at,
               (SELECT COUNT(*) FROM saspay_webhook_events w
                WHERE w.transaction_id = o.saspay_transaction_id
                  AND w.event = 'transaction.success'
                  AND w.processed_at IS NOT NULL) AS processed_success_count,
               (SELECT COUNT(*) FROM transactions_ledger l WHERE l.order_id = o.id) AS ledger_count,
               (SELECT COUNT(*) FROM donations d WHERE d.order_id = o.id) AS donation_count,
               (SELECT COUNT(*) FROM votes v WHERE v.order_id = o.id) AS vote_count,
               (SELECT COUNT(*) FROM tickets t WHERE t.order_id = o.id) AS ticket_count
        FROM orders o
        WHERE o.payment_provider = 'saspay' AND o.status = 'paid'
          AND (
            o.saspay_transaction_id IS NULL
            OR o.saspay_status IS NULL
            OR o.saspay_status NOT IN ('SUCCESS', 'PAID')
          )
        ORDER BY o.created_at DESC
      `);
      res.json({ suspicious: result.rows });
    });

    router.post('/admin/saspay-test-session', requireSuperAdmin, async (_req, res) => {
      const secretKey = process.env.SASPAY_SECRET_KEY?.trim() || '';
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      if (!secretKey) {
        res.status(503).json({ error: 'SASPAY_SECRET_KEY est absente.' });
        return;
      }
      if (!siteUrl) {
        res.status(503).json({ error: 'NEXT_PUBLIC_SITE_URL est absente.' });
        return;
      }
      try {
        getConfiguredSasPaySecretKey(secretKey);
        const session = await createSasPayCheckoutSession({
          amount: 100,
          currency: 'XOF',
          description: 'Session de test VotesLab — 100 F',
          customerName: 'Diagnostic VotesLab',
          customerEmail: 'diagnostic@voteslab.local',
          returnUrl: `${siteUrl.replace(/\/$/, '')}/admin/diagnostic-paiement`,
          orderId: `diagnostic-${generateId('diag')}`,
        }, secretKey);
        res.json({ checkoutUrl: session.checkout_url });
      } catch (error) {
        console.error('SasPay test session failed:', error);
        res.status(502).json({
          error: error instanceof Error ? error.message : 'SasPay n’a pas pu créer la session.',
        });
      }
    });
  });

  router.put('/admin/payouts/:id/status', requireSuperAdmin, async (req: AuthedRequest, res) => {
    if (req.body?.status !== 'paid') {
      res.status(400).json({ error: 'Statut de retrait invalide.' });
      return;
    }
    const payoutId = sanitizeText(req.params.id, 100);
    const reference = sanitizeText(req.body?.reference, 120);
    if (!reference) {
      res.status(400).json({ error: 'La référence du paiement SasPay est obligatoire.' });
      return;
    }
    const transaction = await db.transaction('write');
    try {
      const payoutResult = await transaction.execute({
        sql: `SELECT id, organization_id, amount, currency, commission_amount, net_amount, status
              FROM payouts WHERE id = ?`,
        args: [payoutId],
      });
      const payout = payoutResult.rows[0];
      if (!payout) {
        await transaction.rollback();
        res.status(404).json({ error: 'Demande de retrait introuvable.' });
        return;
      }
      if (!['pending', 'approved'].includes(String(payout.status))) {
        await transaction.rollback();
        res.status(409).json({ error: 'Cette demande de retrait a déjà été traitée.' });
        return;
      }
      const now = new Date().toISOString();
      const updated = await transaction.execute({
        sql: `UPDATE payouts SET status = 'paid', paid_at = ?, reference = ?
              WHERE id = ? AND status IN ('pending', 'approved')`,
        args: [now, reference, payoutId],
      });
      if (updated.rowsAffected !== 1) {
        await transaction.rollback();
        res.status(409).json({ error: 'Le statut du retrait a changé. Actualisez la page.' });
        return;
      }
      const owner = await transaction.execute({
        sql: `SELECT user_id FROM organization_members
              WHERE organization_id = ? AND role = 'owner' LIMIT 1`,
        args: [payout.organization_id],
      });
      await transaction.execute({
        sql: `INSERT INTO audit_logs (id, actor, action, target, details_json, created_at)
              VALUES (?, ?, 'PROCESS_PAYOUT', ?, ?, ?)`,
        args: [
          generateId('aud'),
          req.session!.userId,
          payoutId,
          JSON.stringify({
            amount: payout.amount,
            commission: payout.commission_amount,
            net: payout.net_amount,
            reference,
          }),
          now,
        ],
      });
      await transaction.commit();
      if (owner.rows[0]?.user_id) {
        await notify({
          userId: String(owner.rows[0].user_id),
          type: 'payout_paid',
          title: 'Votre retrait a été traité',
          message: `Votre retrait de ${Number(payout.net_amount).toLocaleString('fr-FR')} ${payout.currency} a été marqué comme payé. Référence : ${reference}.`,
          link: '/dashboard/retraits',
          emailMode: 'immediate',
        }).catch((error: unknown) => console.error('Could not notify the organizer about a processed payout:', error));
      }
      res.json({ ok: true, status: 'paid' });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  });

  router.get('/admin/users', requireSuperAdmin, async (req, res) => {
    const search = sanitizeText(req.query.search, 100).toLowerCase();
    const result = await db.execute({
      sql: `SELECT u.id, u.name, u.email, u.phone, u.platform_role AS role,
                   u.status, u.created_at, u.last_login_at,
                   COALESCE(
                     (SELECT kr.status FROM kyc_requests kr WHERE kr.user_id = u.id
                      ORDER BY kr.requested_at DESC LIMIT 1),
                     CASE o.kyc_status
                       WHEN 'pending' THEN 'en_attente'
                       WHEN 'verified' THEN 'approuvé'
                       WHEN 'rejected' THEN 'refusé'
                       ELSE 'non_verifie'
                     END
                   ) AS kyc_status
            FROM users u
            LEFT JOIN organization_members om ON om.user_id = u.id AND om.role = 'owner'
            LEFT JOIN organizations o ON o.id = om.organization_id
            WHERE ? = ''
               OR instr(lower(u.name), ?) > 0
               OR instr(lower(u.email), ?) > 0
               OR instr(lower(COALESCE(u.phone, '')), ?) > 0
            GROUP BY u.id
            ORDER BY u.created_at DESC
            LIMIT 200`,
      args: [search, search, search, search],
    });
    res.json({ users: result.rows });
  });

  router.get('/admin/users/:id', requireSuperAdmin, async (req, res) => {
    const userId = sanitizeText(req.params.id, 100);
    if (!userId) {
      res.status(400).json({ error: 'Identifiant utilisateur invalide.' });
      return;
    }

    const userResult = await db.execute({
      sql: `SELECT id, name, email, phone, country, platform_role AS role,
                   status, created_at, last_login_at
            FROM users WHERE id = ?`,
      args: [userId],
    });
    const user = userResult.rows[0];
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }

    const [organizations, kycHistory, events, activities] = await Promise.all([
      db.execute({
        sql: `SELECT o.id, o.name, o.status, o.kyc_status, om.role
              FROM organization_members om JOIN organizations o ON o.id = om.organization_id
              WHERE om.user_id = ? ORDER BY o.created_at DESC`,
        args: [userId],
      }),
      db.execute({
        sql: `SELECT id, status, document_type, full_name, country, phone,
                     rejection_reason, requested_at, decided_at, decided_by
              FROM kyc_requests WHERE user_id = ? ORDER BY requested_at DESC LIMIT 50`,
        args: [userId],
      }),
      db.execute({
        sql: `SELECT e.id, e.title, e.type, e.status, e.starts_at, e.ends_at, e.currency,
                     o.name AS organization_name,
                     (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v
                      WHERE v.event_id = e.id AND v.cancelled = 0) AS votes,
                     (SELECT COUNT(*) FROM tickets t
                      WHERE t.event_id = e.id AND t.status != 'cancelled') AS tickets_sold,
                     (SELECT COALESCE(SUM(CASE WHEN l.payment_provider = 'saspay'
                       THEN CAST(l.saspay_charged AS REAL) ELSE l.gross_amount END), 0) FROM transactions_ledger l
                      JOIN orders ord ON ord.id = l.order_id WHERE ord.event_id = e.id) AS gross,
                     (SELECT COALESCE(SUM(l.platform_commission), 0) FROM transactions_ledger l
                      JOIN orders ord ON ord.id = l.order_id WHERE ord.event_id = e.id) AS commission
              FROM events e
              JOIN organizations o ON o.id = e.organization_id
              JOIN organization_members om ON om.organization_id = o.id
              WHERE om.user_id = ?
              GROUP BY e.id
              ORDER BY e.created_at DESC LIMIT 200`,
        args: [userId],
      }),
      db.execute({
        sql: `SELECT id, action, target, details_json, created_at
              FROM audit_logs WHERE actor = ? OR target = ?
              ORDER BY created_at DESC LIMIT 30`,
        args: [userId, userId],
      }),
    ]);
    res.json({
      user,
      organizations: organizations.rows,
      kycHistory: kycHistory.rows,
      events: events.rows,
      activities: activities.rows,
    });
  });

  router.get('/admin/events/pending-count', requireSuperAdmin, async (_req, res) => {
    const result = await db.execute(
      `SELECT COUNT(*) AS count,
              SUM(CASE WHEN type = 'donation' THEN 1 ELSE 0 END) AS donation_count
       FROM events WHERE status = 'pending'`,
    );
    res.json({
      count: Number(result.rows[0]?.count ?? 0),
      donationCount: Number(result.rows[0]?.donation_count ?? 0),
    });
  });

  router.get('/admin/events', requireSuperAdmin, async (req, res) => {
    const status = sanitizeText(req.query.status, 20);
    const type = sanitizeText(req.query.type, 20);
    const supportedStatuses = ['pending', 'draft', 'live', 'upcoming', 'ended', 'rejected', 'suspended'];
    if (status && status !== 'all' && !supportedStatuses.includes(status)) {
      res.status(400).json({ error: 'Filtre événement invalide.' });
      return;
    }
    const conditions: string[] = [];
    const args: string[] = [];
    if (status && status !== 'all') {
      conditions.push('e.status = ?');
      args.push(status);
    }
    if (type === 'donation') {
      conditions.push(`e.type = 'donation'`);
    } else if (type === 'ticket' || type === 'vote') {
      conditions.push('e.type IN (?, ?)');
      args.push(type, 'both');
    } else if (type && type !== 'all') {
      res.status(400).json({ error: 'Filtre de type invalide.' });
      return;
    }
    const filter = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.execute(
      `SELECT e.id, e.title, e.type, e.status, e.starts_at, e.ends_at, e.currency,
              e.rejection_reason, o.name AS organization_name,
              (SELECT COALESCE(SUM(v.quantity), 0) FROM votes v
               WHERE v.event_id = e.id AND v.cancelled = 0) AS votes,
              (SELECT COUNT(*) FROM tickets t
               WHERE t.event_id = e.id AND t.status != 'cancelled') AS tickets_sold
       FROM events e JOIN organizations o ON o.id = e.organization_id
       ${filter}
       ORDER BY CASE e.status WHEN 'pending' THEN 0 ELSE 1 END, e.created_at DESC LIMIT 500`,
      args,
    );
    res.json({ events: result.rows });
  });

  router.get('/admin/events/:id', requireSuperAdmin, async (req, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const result = await db.execute({
      sql: `SELECT e.*, o.name AS organization_name, u.name AS organizer_name, u.email AS organizer_email
            FROM events e
            JOIN organizations o ON o.id = e.organization_id
            LEFT JOIN organization_members om ON om.organization_id = o.id AND om.role = 'owner'
            LEFT JOIN users u ON u.id = om.user_id
            WHERE e.id = ?`,
      args: [eventId],
    });
    const event = result.rows[0];
    if (!event) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }
    const [settings, categories, candidates, ticketTypes, donationCampaign] = await Promise.all([
      db.execute({ sql: `SELECT * FROM event_settings WHERE event_id = ?`, args: [eventId] }),
      db.execute({ sql: `SELECT * FROM categories WHERE event_id = ? ORDER BY sort_order`, args: [eventId] }),
      db.execute({ sql: `SELECT * FROM candidates WHERE event_id = ? ORDER BY number`, args: [eventId] }),
      db.execute({ sql: `SELECT * FROM ticket_types WHERE event_id = ? ORDER BY price`, args: [eventId] }),
      db.execute({ sql: `SELECT goal_amount, suggested_amounts_json, allow_custom_amount FROM donation_campaigns WHERE event_id = ?`, args: [eventId] }),
    ]);
    res.json({
      event,
      settings: settings.rows[0] || null,
      categories: categories.rows,
      candidates: candidates.rows,
      ticketTypes: ticketTypes.rows,
      donationCampaign: donationCampaign.rows[0] || null,
    });
  });

  router.post('/admin/events/:id/decision', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const decision = req.body?.decision;
    const reason = sanitizeText(req.body?.reason, 1000);
    if (!['approve', 'reject'].includes(decision)) {
      res.status(400).json({ error: 'Décision de validation invalide.' });
      return;
    }
    if (decision === 'reject' && !reason) {
      res.status(400).json({ error: 'Le motif du refus est obligatoire.' });
      return;
    }
    const eventResult = await db.execute({
      sql: `SELECT id, title, organization_id, status, starts_at, ends_at, type, slug FROM events WHERE id = ?`,
      args: [eventId],
    });
    const event = eventResult.rows[0];
    if (!event) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }
    if (event.status !== 'pending') {
      res.status(409).json({ error: 'Cet événement n’est plus en attente de validation.' });
      return;
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const nextStatus = decision === 'reject'
      ? 'rejected'
      : new Date(String(event.ends_at)).getTime() <= now.getTime()
        ? 'ended'
        : new Date(String(event.starts_at)).getTime() > now.getTime()
          ? 'upcoming'
          : 'live';
    const updated = await db.execute({
      sql: `UPDATE events
            SET status = ?, rejection_reason = ?, reviewed_at = ?, reviewed_by = ?
            WHERE id = ? AND status = 'pending'`,
      args: [nextStatus, decision === 'reject' ? reason : null, nowIso, req.session!.userId, eventId],
    });
    if (updated.rowsAffected !== 1) {
      res.status(409).json({ error: 'Le statut a changé. Actualisez la page.' });
      return;
    }
    await logAudit(req.session!.userId, decision === 'approve' ? 'ADMIN_APPROVE_EVENT' : 'ADMIN_REJECT_EVENT', eventId, {
      reason: decision === 'reject' ? reason : '',
      status: nextStatus,
    });
    const owner = await db.execute({
      sql: `SELECT u.id FROM organization_members om JOIN users u ON u.id = om.user_id
            WHERE om.organization_id = ? AND om.role = 'owner' LIMIT 1`,
      args: [event.organization_id],
    });
    if (owner.rows[0]?.id) {
      const approved = decision === 'approve';
      await notify({
        userId: String(owner.rows[0].id),
        type: approved ? 'event_approved' : 'event_rejected',
        title: approved
          ? event.type === 'donation' ? 'Votre campagne de dons a été validée' : 'Votre événement a été validé'
          : event.type === 'donation' ? 'Votre campagne de dons a été refusée' : 'Votre événement a été refusé',
        message: approved
          ? 'Votre événement a été validé, connectez-vous à votre dashboard pour continuer'
          : `Votre événement a été refusé : ${reason}`,
        link: event.type === 'donation' ? '/dashboard/dons' : `/dashboard/evenements/${eventId}`,
        emailMode: 'immediate',
      }).catch((error: unknown) => console.error('Could not notify the organizer about the event decision:', error));
    }
    res.json({ ok: true, status: nextStatus });
  });

  router.put('/admin/events/:id/status', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const eventId = sanitizeText(req.params.id, 100);
    const action = req.body?.action;
    if (!eventId || !['suspend', 'reactivate'].includes(action)) {
      res.status(400).json({ error: 'Action de modération invalide.' });
      return;
    }

    const eventResult = await db.execute({
      sql: `SELECT id, status FROM events WHERE id = ?`,
      args: [eventId],
    });
    const event = eventResult.rows[0];
    if (!event) {
      res.status(404).json({ error: 'Événement introuvable.' });
      return;
    }

    let nextStatus = '';
    let auditAction = '';
    let details: Record<string, unknown> = {};
    if (action === 'suspend') {
      const currentStatus = String(event.status);
      if (!['live', 'upcoming'].includes(currentStatus)) {
        res.status(409).json({ error: 'Seuls les événements publiés peuvent être suspendus.' });
        return;
      }
      nextStatus = 'suspended';
      auditAction = 'ADMIN_SUSPEND_EVENT';
      details = { previousStatus: currentStatus };
    } else {
      if (event.status !== 'suspended') {
        res.status(409).json({ error: 'Cet événement n’est pas suspendu.' });
        return;
      }
      const suspensionResult = await db.execute({
        sql: `SELECT details_json FROM audit_logs
              WHERE target = ? AND action = 'ADMIN_SUSPEND_EVENT'
              ORDER BY created_at DESC LIMIT 1`,
        args: [eventId],
      });
      try {
        const suspensionDetails = JSON.parse(String(suspensionResult.rows[0]?.details_json || '{}')) as {
          previousStatus?: string;
        };
        nextStatus = ['live', 'upcoming'].includes(String(suspensionDetails.previousStatus))
          ? String(suspensionDetails.previousStatus)
          : '';
      } catch {
        nextStatus = '';
      }
      if (!nextStatus) {
        res.status(409).json({ error: 'Le statut initial de cet événement est introuvable.' });
        return;
      }
      auditAction = 'ADMIN_REACTIVATE_EVENT';
      details = { restoredStatus: nextStatus };
    }

    const update = await db.execute({
      sql: `UPDATE events SET status = ? WHERE id = ? AND status = ?`,
      args: [nextStatus, eventId, event.status],
    });
    if (update.rowsAffected !== 1) {
      res.status(409).json({ error: 'Le statut de l’événement a changé. Actualisez la page.' });
      return;
    }
    await logAudit(req.session!.userId, auditAction, eventId, details);
    res.json({ ok: true, status: nextStatus });
  });

  return router;
}

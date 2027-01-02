import { config } from 'dotenv';
import { createClient } from '@libsql/client';

config({ path: '.env.local' });

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url || !authToken) throw new Error('TURSO_DATABASE_URL/TURSO_AUTH_TOKEN requis.');

const db = createClient({ url, authToken });

const suspicious = await db.execute(`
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
  WHERE o.payment_provider = 'saspay'
    AND o.status = 'paid'
    AND (
      o.saspay_transaction_id IS NULL
      OR o.saspay_status IS NULL
      OR o.saspay_status NOT IN ('SUCCESS', 'PAID')
      OR (
        (SELECT COUNT(*) FROM saspay_webhook_events w
         WHERE w.transaction_id = o.saspay_transaction_id
           AND w.event = 'transaction.success'
           AND w.processed_at IS NOT NULL) = 0
        AND o.saspay_status NOT IN ('SUCCESS', 'PAID')
      )
    )
  ORDER BY o.created_at DESC
`);

const recentPaid = await db.execute(`
  SELECT o.id, o.event_id, o.type, o.amount, o.currency, o.status,
         o.payment_provider, o.saspay_transaction_id, o.saspay_reference,
         o.saspay_status, o.created_at, o.paid_at,
         (SELECT COUNT(*) FROM saspay_webhook_events w
          WHERE w.transaction_id = o.saspay_transaction_id
            AND w.event = 'transaction.success'
            AND w.processed_at IS NOT NULL) AS processed_success_count,
         (SELECT COUNT(*) FROM donations d WHERE d.order_id = o.id) AS donation_count,
         (SELECT COUNT(*) FROM votes v WHERE v.order_id = o.id) AS vote_count,
         (SELECT COUNT(*) FROM tickets t WHERE t.order_id = o.id) AS ticket_count
  FROM orders o
  WHERE o.payment_provider = 'saspay'
    AND o.status = 'paid'
  ORDER BY o.created_at DESC
  LIMIT 100
`);

const recentDonations = await db.execute(`
  SELECT d.id, d.order_id, d.event_id, d.donor_name, d.anonymous,
         d.amount, d.currency, d.created_at,
         o.status AS order_status, o.saspay_transaction_id,
         o.saspay_status, o.paid_at
  FROM donations d
  LEFT JOIN orders o ON o.id = d.order_id
  ORDER BY d.created_at DESC
  LIMIT 100
`);

const campaignOrders = await db.execute(`
  SELECT o.*, e.title AS event_title, e.slug AS event_slug
  FROM orders o
  JOIN events e ON e.id = o.event_id
  WHERE e.title = 'Don pour les orphelins'
    AND o.type = 'donation'
  ORDER BY o.created_at ASC
`);

const campaignOrderIds = campaignOrders.rows.map((row) => String(row.id));
const campaignWebhookEvents = campaignOrderIds.length
  ? await db.execute({
      sql: `SELECT w.*, o.id AS order_id
            FROM saspay_webhook_events w
            LEFT JOIN orders o ON o.saspay_transaction_id = w.transaction_id
              OR o.saspay_reference = w.reference
            WHERE o.id IN (${campaignOrderIds.map(() => '?').join(',')})
            ORDER BY w.received_at ASC, w.id ASC`,
      args: campaignOrderIds,
    })
  : { rows: [] };

const orderColumns = await db.execute(`PRAGMA table_info(orders)`);
const webhookColumns = await db.execute(`PRAGMA table_info(saspay_webhook_events)`);

const paidWithoutEvidence = await db.execute(`
  SELECT o.id, o.event_id, o.type, o.amount, o.currency, o.status,
         o.payment_provider, o.saspay_transaction_id, o.saspay_reference,
         o.saspay_status, o.created_at, o.paid_at,
         (SELECT COUNT(*) FROM saspay_webhook_events w
          WHERE w.transaction_id = o.saspay_transaction_id
            AND w.event = 'transaction.success'
            AND w.processed_at IS NOT NULL) AS processed_success_count
  FROM orders o
  WHERE o.payment_provider = 'saspay'
    AND o.status = 'paid'
    AND (
      o.saspay_transaction_id IS NULL
      OR o.saspay_status IS NULL
      OR o.saspay_status NOT IN ('SUCCESS', 'PAID')
    )
    AND (
      SELECT COUNT(*) FROM saspay_webhook_events w
      WHERE w.transaction_id = o.saspay_transaction_id
        AND w.event = 'transaction.success'
        AND w.processed_at IS NOT NULL
    ) = 0
  ORDER BY o.created_at DESC
`);

const allPaidOrders = await db.execute(`
  SELECT o.id, o.event_id, o.type, o.amount, o.currency, o.status,
         o.payment_provider, o.saspay_transaction_id, o.saspay_reference,
         o.saspay_status, o.created_at, o.paid_at,
         (SELECT COUNT(*) FROM saspay_webhook_events w
          WHERE w.transaction_id = o.saspay_transaction_id
            AND w.event = 'transaction.success'
            AND w.processed_at IS NOT NULL) AS processed_success_count,
         (SELECT COUNT(*) FROM donations d WHERE d.order_id = o.id) AS donation_count,
         (SELECT COUNT(*) FROM votes v WHERE v.order_id = o.id) AS vote_count,
         (SELECT COUNT(*) FROM tickets t WHERE t.order_id = o.id) AS ticket_count
  FROM orders o
  WHERE o.status = 'paid'
  ORDER BY o.created_at DESC
`);

console.log('SUSPICIOUS_PAID_SASPAY_ORDERS');
console.log(JSON.stringify(suspicious.rows, null, 2));
console.log('RECENT_PAID_SASPAY_ORDERS');
console.log(JSON.stringify(recentPaid.rows, null, 2));
console.log('RECENT_DONATIONS');
console.log(JSON.stringify(recentDonations.rows, null, 2));
console.log('CAMPAIGN_ORDERS');
console.log(JSON.stringify(campaignOrders.rows, null, 2));
console.log('CAMPAIGN_WEBHOOK_EVENTS');
console.log(JSON.stringify(campaignWebhookEvents.rows, null, 2));
console.log('ORDER_COLUMNS');
console.log(JSON.stringify(orderColumns.rows, null, 2));
console.log('WEBHOOK_COLUMNS');
console.log(JSON.stringify(webhookColumns.rows, null, 2));
console.log('PAID_WITHOUT_SUCCESS_EVIDENCE');
console.log(JSON.stringify(paidWithoutEvidence.rows, null, 2));
console.log('ALL_PAID_ORDERS');
console.log(JSON.stringify(allPaidOrders.rows, null, 2));

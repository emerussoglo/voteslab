import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import {
  calculateSasPayCommission,
  createSasPayCheckoutSession,
  parseSasPayAmount,
  verifySasPayWebhookSignature,
} from './saspay.ts';

test('checkout creation uses the sandbox API contract and keeps credentials server-side', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  let requestedHeaders: Headers | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    requestedHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      data: {
        id: 'session-id',
        slug: 'session-slug',
        checkout_url: 'https://pay.saspay.me/checkout/session-slug',
        status: 'PENDING',
      },
    }), { status: 201 });
  };
  try {
    const session = await createSasPayCheckoutSession({
      amount: 5000,
      currency: 'XOF',
      description: 'Vote',
      customerName: 'Test Client',
      customerEmail: 'client@example.com',
      customerPhone: '+22500000000',
      country: 'CI',
      returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
      orderId: 'order-id',
    }, 'sk_test_placeholder');

    assert.equal(requestedUrl, 'https://sandbox-api.saspay.me/api/v1/checkout-sessions/');
    assert.equal(requestedHeaders?.get('authorization'), 'Bearer sk_test_placeholder');
    assert.equal(requestBody?.amount, '5000.00');
    assert.equal(requestBody?.currency, 'XOF');
    assert.deepEqual(requestBody?.metadata, { voteslab_order_id: 'order-id' });
    assert.equal(session.checkout_url, 'https://pay.saspay.me/checkout/session-slug');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SasPay webhook signatures accept valid raw-body HMAC and reject tampering or stale timestamps', () => {
  const secret = 'test-webhook-secret';
  const timestamp = '1710000000';
  const rawBody = '{"event":"transaction.success","data":{"id":"txn"}}';
  const signature = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  assert.equal(verifySasPayWebhookSignature(rawBody, timestamp, signature, secret, 1710000000), true);
  assert.equal(verifySasPayWebhookSignature(`${rawBody} `, timestamp, signature, secret, 1710000000), false);
  assert.equal(verifySasPayWebhookSignature(rawBody, timestamp, signature, secret, 1710000301), false);
});

test('SasPay fee and commission calculations use the customer charged amount', () => {
  assert.equal(parseSasPayAmount('1250.50'), 1251);
  assert.equal(calculateSasPayCommission('5000.00', 12), 600);
  assert.equal(calculateSasPayCommission('5125.00', 12), 615);
});

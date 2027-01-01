
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import {
  SasPayApiError,
  calculateSasPayCommission,
  createSasPayCheckoutSession,
  getConfiguredSasPaySecretKey,
  getSasPayMode,
  isSandboxWebhookSimulationAllowed,
  parseSasPayAmount,
  verifySasPayWebhookSignature,
} from './saspay.ts';
import { getPaymentProvider } from '../../server/paymentProvider.ts';

const FAKE_TEST_KEY = 'sk_test_UNIT_TEST_ONLY';
const FAKE_LIVE_KEY = 'sk_live_UNIT_TEST_ONLY';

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
      success: true,
      data: {
        id: 'session-id',
        slug: 'session-slug',
        checkout_url: 'https://sandbox-checkout.saspay.me/checkout/session-slug',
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
      returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
      orderId: 'order-id',
    }, FAKE_TEST_KEY);

    assert.equal(requestedUrl, 'https://sandbox-api.saspay.me/api/v1/checkout-sessions/');
    assert.equal(requestedHeaders?.get('authorization'), `Bearer ${FAKE_TEST_KEY}`);
    assert.equal(requestBody?.amount, '5000.00');
    assert.equal(requestBody?.currency, 'XOF');
    assert.equal(requestBody?.customer_name, 'Test Client');
    assert.equal(requestBody?.customer_email, 'client@example.com');
    assert.equal(requestBody?.return_url, 'https://voteslab.example/paiement/retour?commande=order-id');
    assert.deepEqual(requestBody?.metadata, { voteslab_order_id: 'order-id' });
    assert.equal('customer_phone' in (requestBody || {}), false);
    assert.equal('country' in (requestBody || {}), false);
    assert.equal(session.checkout_url, 'https://sandbox-checkout.saspay.me/checkout/session-slug');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checkout creation accepts the unwrapped SasPay response shape', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 'session-id',
    slug: 'session-slug',
    checkout_url: 'https://pay.saspay.me/checkout/session-slug',
    status: 'PENDING',
  }), { status: 201 });

  try {
    const session = await createSasPayCheckoutSession({
      amount: 5000,
      currency: 'XOF',
      description: 'Billet',
      customerName: 'Client Test',
      customerEmail: 'client@example.com',
      returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
      orderId: 'order-id',
    }, FAKE_LIVE_KEY);

    assert.equal(session.checkout_url, 'https://pay.saspay.me/checkout/session-slug');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('live checkout accepts the actual checkout.saspay.me host', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 'session-id',
    slug: 'session-slug',
    checkout_url: 'https://checkout.saspay.me/session-slug',
    status: 'PENDING',
  }), { status: 201 });

  try {
    const session = await createSasPayCheckoutSession({
      amount: 500,
      currency: 'XOF',
      description: 'Don',
      customerName: 'Client Test',
      customerEmail: 'client@example.com',
      returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
      orderId: 'order-id',
    }, FAKE_LIVE_KEY);

    assert.equal(session.checkout_url, 'https://checkout.saspay.me/session-slug');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sandbox checkout URLs cannot point to the live checkout host', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 'session-id',
    slug: 'session-slug',
    checkout_url: 'https://pay.saspay.me/checkout/session-slug',
    status: 'PENDING',
  }), { status: 201 });

  try {
    await assert.rejects(
      createSasPayCheckoutSession({
        amount: 5000,
        currency: 'XOF',
        description: 'Test',
        customerName: 'Client Test',
        customerEmail: 'client@example.com',
        returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
        orderId: 'order-id',
      }, FAKE_TEST_KEY),
      /adresse de paiement non sécurisée/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checkout errors retain their HTTP status and response body for server logs', async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;

  globalThis.fetch = async () => new Response(
    '{"message":"invalid checkout"}',
    { status: 422 },
  );

  console.error = () => undefined;

  try {
    await assert.rejects(
      createSasPayCheckoutSession({
        amount: 5000,
        currency: 'XOF',
        description: 'Don',
        customerName: 'Client Test',
        customerEmail: 'client@example.com',
        returnUrl: 'https://voteslab.example/paiement/retour?commande=order-id',
        orderId: 'order-id',
      }, FAKE_TEST_KEY),
      (error: unknown) => error instanceof SasPayApiError
        && error.status === 422
        && error.responseBody === '{"message":"invalid checkout"}',
    );
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});

test('SasPay is selected when a test or live secret key is configured', () => {
  const originalKey = process.env.SASPAY_SECRET_KEY;

  try {
    process.env.SASPAY_SECRET_KEY = FAKE_TEST_KEY;
    assert.equal(getPaymentProvider().name, 'saspay');

    process.env.SASPAY_SECRET_KEY = FAKE_LIVE_KEY;
    assert.equal(getPaymentProvider().name, 'saspay');
  } finally {
    if (originalKey === undefined) {
      delete process.env.SASPAY_SECRET_KEY;
    } else {
      process.env.SASPAY_SECRET_KEY = originalKey;
    }
  }
});

test('SasPay mode and sandbox webhook simulation follow the configured key', () => {
  assert.equal(getSasPayMode('sk_test_placeholder'), 'test');
  assert.equal(getSasPayMode('sk_live_placeholder'), 'live');
  assert.equal(getSasPayMode('invalid'), null);

  assert.equal(isSandboxWebhookSimulationAllowed('sk_test_placeholder', 'sandbox'), true);
  assert.equal(isSandboxWebhookSimulationAllowed('sk_live_placeholder', 'sandbox'), false);
});

test('configured SasPay keys reject placeholders and incomplete values', () => {
  assert.throws(
    () => getConfiguredSasPaySecretKey('sk_live_placeholder'),
    /placeholder/,
  );

  assert.throws(
    () => getConfiguredSasPaySecretKey('sk_live_incomplete'),
    /incomplète/,
  );
});

test('SasPay webhook signatures accept any configured live/test/fallback secret', () => {
  const rawBody = '{"event":"transaction.success","data":{"id":"txn"}}';
  const timestamp = String(Math.floor(Date.now() / 1000));

  const signature = createHmac('sha256', 'test-secret')
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  assert.equal(
    verifySasPayWebhookSignature(
      rawBody,
      timestamp,
      signature,
      ['live-secret', 'test-secret', 'fallback-secret'],
      Number(timestamp),
    ),
    true,
  );

  assert.equal(isSandboxWebhookSimulationAllowed('invalid', 'sandbox'), false);
  assert.equal(isSandboxWebhookSimulationAllowed('', 'sandbox'), true);
  assert.equal(isSandboxWebhookSimulationAllowed('', 'live'), false);
});

test('SasPay webhook signatures accept valid raw-body HMAC and reject tampering or stale timestamps', () => {
  const secret = 'test-webhook-secret';
  const timestamp = '1710000000';
  const rawBody = '{"event":"transaction.success","data":{"id":"txn"}}';

  const signature = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  assert.equal(
    verifySasPayWebhookSignature(rawBody, timestamp, signature, secret, 1710000000),
    true,
  );

  assert.equal(
    verifySasPayWebhookSignature(`${rawBody} `, timestamp, signature, secret, 1710000000),
    false,
  );

  assert.equal(
    verifySasPayWebhookSignature(rawBody, timestamp, signature, secret, 1710000301),
    false,
  );
});

test('SasPay fee and commission calculations use the customer charged amount', () => {
  assert.equal(parseSasPayAmount('1250.50'), 1251);
  assert.equal(calculateSasPayCommission('5000.00', 12), 600);
  assert.equal(calculateSasPayCommission('5125.00', 12), 615);
});

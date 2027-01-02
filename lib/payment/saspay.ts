import { createHmac, timingSafeEqual } from 'node:crypto';

const LIVE_API_URL = 'https://api.saspay.me/api/v1';
const TEST_API_URL = 'https://sandbox-api.saspay.me/api/v1';

export type SasPayFeeChargeMode = 'ADD_ON' | 'DEDUCTED';

export interface SasPayCheckoutSession {
  id: string;
  slug: string;
  checkout_url: string;
  status: string;
}

export interface SasPayCheckoutStatus {
  id: string;
  slug: string;
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | string;
  transaction_id?: string | null;
  transaction_status?: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | string | null;
  transaction_reference?: string | null;
}

export interface SasPayPaymentStatus {
  id: string;
  reference?: string;
  requested_amount?: string;
  client_fee?: string;
  debited_amount?: string;
  net_amount?: string;
  fee_charge_mode?: SasPayFeeChargeMode | '';
  currency?: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | string;
}

export interface SasPayTransactionAmounts {
  amount: string;
  fee: string;
  charged: string;
  netAmount: string;
  feeChargeMode: SasPayFeeChargeMode;
  currency: string;
}

export function getSasPayMode(secretKey = process.env.SASPAY_SECRET_KEY?.trim() || ''): 'test' | 'live' | null {
  if (secretKey.startsWith('sk_test_')) return 'test';
  if (secretKey.startsWith('sk_live_')) return 'live';
  return null;
}

export function getConfiguredSasPaySecretKey(
  secretKey = process.env.SASPAY_SECRET_KEY?.trim() || '',
): string {
  if (!secretKey) throw new Error('SASPAY_SECRET_KEY est absente.');
  if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
    throw new Error('SASPAY_SECRET_KEY doit commencer par sk_test_ ou sk_live_.');
  }
  if (
    /placeholder/i.test(secretKey) ||
    /x{4,}/i.test(secretKey) ||
    secretKey.includes('9g8k7j6h5g4f3d2s1a0b9c8v7n6m5l4k3j2h1g0f9e8d')
  ) {
    throw new Error('SASPAY_SECRET_KEY est une valeur placeholder. Remplacez-la par la clé réelle créée dans SasPay.');
  }
  if (!/^sk_(test|live)_[A-Za-z0-9]{20,64}$/.test(secretKey)) {
    throw new Error('SASPAY_SECRET_KEY est incomplète ou mal formatée.');
  }
  return secretKey;
}

export function isSandboxWebhookSimulationAllowed(
  secretKey = process.env.SASPAY_SECRET_KEY?.trim() || '',
  configuredProvider = process.env.PAYMENT_PROVIDER,
): boolean {
  if (secretKey) return getSasPayMode(secretKey) === 'test';
  return !configuredProvider || configuredProvider === 'sandbox';
}

export class SasPayApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly responseBody: string,
  ) {
    super(message);
    this.name = 'SasPayApiError';
  }

  userMessage(): string {
    if (this.status === 422) {
      return 'SasPay ne peut pas traiter ce paiement. Vérifiez le montant et les informations saisies.';
    }
    if (this.status === 403) {
      return 'La clé SasPay ne permet pas les encaissements. Vérifiez le scope PAYIN ou BOTH dans le tableau de bord.';
    }
    if (this.status === 429) {
      return 'SasPay reçoit trop de demandes pour le moment. Réessayez dans quelques instants.';
    }
    if (this.status === 401) {
      return 'La clé API SasPay est invalide, expirée ou révoquée. Remplacez SASPAY_SECRET_KEY par la clé réelle du compte SasPay Live.';
    }
    return 'Le paiement est momentanément indisponible, réessayez dans un instant';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function responseData(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error('Réponse SasPay invalide.');
  return isRecord(value.data) ? value.data : value;
}

function apiUrl(secretKey: string): string {
  const mode = getSasPayMode(secretKey);
  if (mode === 'test') return TEST_API_URL;
  if (mode === 'live') return LIVE_API_URL;
  throw new Error('SASPAY_SECRET_KEY doit commencer par sk_test_ ou sk_live_.');
}

interface SasPayApiResponse {
  data: Record<string, unknown>;
  status: number;
  responseBody: string;
}

async function request(
  path: string,
  secretKey: string,
  init: RequestInit = {},
  retryCount = 0,
): Promise<SasPayApiResponse> {
  const baseUrl = apiUrl(secretKey);
  let response: Response;
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...init,
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      });
      break;
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      const retryable = timedOut || (error instanceof Error && error.message.includes('fetch failed'));
      if (!retryable || retryCount >= 2) {
        throw new SasPayApiError(504, 'TIMEOUT', 'Le paiement est momentanément indisponible, réessayez dans un instant', '');
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (retryCount + 1)));
      return request(path, secretKey, init, retryCount + 1);
    } finally {
      clearTimeout(timer);
    }
  }
  const text = await response.text();
  let decoded: unknown = {};
  try {
    decoded = text ? JSON.parse(text) as unknown : {};
  } catch {
    if (response.ok) {
      console.error('SasPay API response is not valid JSON:', {
        path,
        status: response.status,
        responseBody: text,
      });
      throw new Error('Réponse SasPay invalide.');
    }
  }
  if (!response.ok) {
    console.error('SasPay API request failed:', {
      path,
      status: response.status,
      responseBody: text,
    });
    if ((response.status >= 500 || response.status === 408) && retryCount < 2) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (retryCount + 1)));
      return request(path, secretKey, init, retryCount + 1);
    }
    const body = isRecord(decoded) ? decoded : {};
    const data = isRecord(body.data) ? body.data : body;
    throw new SasPayApiError(
      response.status,
      String(data.code || ''),
      typeof data.message === 'string' ? data.message : '',
      text,
    );
  }
  let data: Record<string, unknown>;
  try {
    data = responseData(decoded);
  } catch (error) {
    console.error('SasPay API response envelope is invalid:', {
      path,
      status: response.status,
      responseBody: text,
    });
    throw error;
  }
  return { data, status: response.status, responseBody: text };
}

export async function createSasPayCheckoutSession(
  input: {
    amount: number;
    currency: string;
    description: string;
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    returnUrl: string;
    orderId: string;
  },
  secretKey = process.env.SASPAY_SECRET_KEY || '',
): Promise<SasPayCheckoutSession> {
  secretKey = getConfiguredSasPaySecretKey(secretKey);
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    throw new Error('Montant de paiement SasPay invalide.');
  }
  const response = await request('/checkout-sessions/', secretKey, {
    method: 'POST',
    body: JSON.stringify({
      amount: input.amount.toFixed(2),
      currency: input.currency,
      description: input.description,
      customer_name: input.customerName,
      customer_email: input.customerEmail,
      ...(input.customerPhone ? { customer_phone: input.customerPhone } : {}),
      return_url: input.returnUrl,
      metadata: { voteslab_order_id: input.orderId },
    }),
  });
  const result = response.data;
  if (
    typeof result.id !== 'string' ||
    typeof result.slug !== 'string' ||
    typeof result.checkout_url !== 'string' ||
    result.status !== 'PENDING'
  ) {
    console.error('SasPay checkout response is incomplete:', {
      status: response.status,
      responseBody: response.responseBody,
    });
    throw new Error('SasPay n’a pas renvoyé checkout_url. Vérifiez la réponse dans les logs serveur.');
  }
  const checkoutUrl = new URL(result.checkout_url);
  const mode = getSasPayMode(secretKey);
  const allowedCheckoutHosts =
    mode === 'test'
      ? new Set(['sandbox-checkout.saspay.me'])
      : new Set(['checkout.saspay.me', 'pay.saspay.me']);
  if (checkoutUrl.protocol !== 'https:' || !allowedCheckoutHosts.has(checkoutUrl.hostname)) {
    console.error('SasPay checkout URL host is not allowed:', {
      status: response.status,
      checkoutHost: checkoutUrl.hostname,
      responseBody: response.responseBody,
    });
    throw new Error('SasPay a renvoyé une adresse de paiement non sécurisée.');
  }
  return {
    id: result.id,
    slug: result.slug,
    checkout_url: checkoutUrl.toString(),
    status: 'PENDING',
  };
}

export async function getSasPayCheckoutStatus(
  sessionId: string,
  secretKey = process.env.SASPAY_SECRET_KEY || '',
): Promise<SasPayCheckoutStatus> {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new Error('Identifiant de session SasPay invalide.');
  const { data: result } = await request(`/checkout-sessions/${encodeURIComponent(sessionId)}/status/`, secretKey);
  if (typeof result.id !== 'string' || typeof result.status !== 'string') {
    throw new Error('SasPay a renvoyé un statut de session incomplet.');
  }
  return {
    id: result.id,
    slug: typeof result.slug === 'string' ? result.slug : '',
    status: result.status,
    transaction_id: typeof result.transaction_id === 'string' ? result.transaction_id : null,
    transaction_status: typeof result.transaction_status === 'string' ? result.transaction_status : null,
    transaction_reference:
      typeof result.transaction_reference === 'string' ? result.transaction_reference : null,
  };
}

export async function verifySasPayPayment(
  paymentId: string,
  secretKey = process.env.SASPAY_SECRET_KEY || '',
): Promise<SasPayPaymentStatus> {
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) throw new Error('Identifiant de transaction SasPay invalide.');
  const { data: result } = await request(`/payments/${encodeURIComponent(paymentId)}/verify/`, secretKey);
  if (typeof result.id !== 'string' || typeof result.status !== 'string') {
    throw new Error('SasPay a renvoyé un statut de paiement incomplet.');
  }
  return {
    id: result.id,
    reference: typeof result.reference === 'string' ? result.reference : undefined,
    requested_amount: typeof result.requested_amount === 'string' ? result.requested_amount : undefined,
    client_fee: typeof result.client_fee === 'string' ? result.client_fee : undefined,
    debited_amount: typeof result.debited_amount === 'string' ? result.debited_amount : undefined,
    net_amount: typeof result.net_amount === 'string' ? result.net_amount : undefined,
    fee_charge_mode:
      result.fee_charge_mode === 'ADD_ON' || result.fee_charge_mode === 'DEDUCTED'
        ? result.fee_charge_mode
        : '',
    currency: typeof result.currency === 'string' ? result.currency : undefined,
    status: result.status,
  };
}

export function verifySasPayWebhookSignature(
  rawBody: string,
  timestamp: string | undefined,
  signature: string | undefined,
  secret: string | string[] = process.env.SASPAY_WEBHOOK_SECRET || '',
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp) || !/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }
  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) return false;
  const actual = Buffer.from(signature, 'hex');
  const secrets = (Array.isArray(secret) ? secret : [secret]).filter(Boolean);
  return secrets.some((currentSecret) => {
    const expected = createHmac('sha256', currentSecret).update(`${timestamp}.${rawBody}`).digest();
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}

export function parseSasPayAmount(value: string): number {
  const cents = parseSasPayCents(value);
  const rounded = (cents + 50n) / 100n;
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Montant SasPay trop élevé.');
  return Number(rounded);
}

export function parseSasPayCents(value: string): bigint {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) throw new Error('Montant SasPay invalide.');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function calculateSasPayCommission(charged: string, percent: number): number {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Error('Taux de commission invalide.');
  const cents = parseSasPayCents(charged);
  const commission = (cents * BigInt(percent) + 5000n) / 10000n;
  if (commission > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Commission SasPay trop élevée.');
  return Number(commission);
}

export function transactionAmountsFromWebhook(data: Record<string, unknown>): SasPayTransactionAmounts {
  const amount = data.amount;
  const fee = data.fee;
  const charged = data.charged;
  const netAmount = data.net_amount;
  const mode = data.fee_charge_mode;
  const currency = data.currency;
  if (
    typeof amount !== 'string' ||
    typeof fee !== 'string' ||
    typeof charged !== 'string' ||
    typeof netAmount !== 'string' ||
    (mode !== 'ADD_ON' && mode !== 'DEDUCTED') ||
    typeof currency !== 'string' ||
    currency.length !== 3
  ) {
    throw new Error('Montants du webhook SasPay invalides.');
  }
  for (const value of [amount, fee, charged, netAmount]) parseSasPayAmount(value);
  return { amount, fee, charged, netAmount, feeChargeMode: mode, currency };
}

export function transactionAmountsFromVerification(
  data: SasPayPaymentStatus,
): SasPayTransactionAmounts {
  if (
    !data.requested_amount ||
    !data.client_fee ||
    !data.debited_amount ||
    !data.net_amount ||
    (data.fee_charge_mode !== 'ADD_ON' && data.fee_charge_mode !== 'DEDUCTED') ||
    !data.currency
  ) {
    throw new Error('Montants de vérification SasPay incomplets.');
  }
  const amounts = {
    amount: data.requested_amount,
    fee: data.client_fee,
    charged: data.debited_amount,
    netAmount: data.net_amount,
    feeChargeMode: data.fee_charge_mode,
    currency: data.currency,
  };
  for (const value of [amounts.amount, amounts.fee, amounts.charged, amounts.netAmount]) {
    parseSasPayAmount(value);
  }
  return amounts;
}

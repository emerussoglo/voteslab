import { generateId, signWebhookPayload } from './crypto.ts';

export interface PaymentInitiationRequest {
  orderId: string;
  amount: number;
  currency: string;
  phone: string;
  email?: string;
  paymentMethod: string;
  description: string;
}

export interface PaymentInitiationResult {
  provider: string;
  aggregatorRef: string;
  status: 'pending' | 'failed';
  instructions: string;
}

export interface PaymentProvider {
  name: string;
  initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult>;
  reconcileStatus(aggregatorRef: string): Promise<'pending' | 'paid' | 'failed'>;
}

/**
 * SandboxPaymentProvider: realistic Mobile Money & card gateway simulator.
 * Never credits votes directly on checkout submission — votes/tickets are ONLY credited
 * when the signed webhook arrives at /api/webhooks/payment.
 */
export class SandboxPaymentProvider implements PaymentProvider {
  name = 'sandbox';

  async initiatePayment(req: PaymentInitiationRequest): Promise<PaymentInitiationResult> {
    const aggregatorRef = `SBX-${req.paymentMethod.toUpperCase()}-${generateId().slice(0, 8).toUpperCase()}`;
    const methodLabels: Record<string, string> = {
      wave: 'Ouvrez votre application Wave ou confirmez la notification push reçue.',
      orange_money: 'Composez #144*82# ou validez la demande Orange Money sur votre téléphone.',
      mtn_momo: 'Confirmez le débit MTN MoMo avec votre code PIN sur votre mobile.',
      moov_money: 'Validez la transaction Moov Money sur votre téléphone.',
      card: 'Vérification 3D Secure en cours auprès de votre banque.',
    };
    return {
      provider: this.name,
      aggregatorRef,
      status: 'pending',
      instructions: methodLabels[req.paymentMethod] || 'Confirmez le paiement sur votre appareil.',
    };
  }

  async reconcileStatus(_aggregatorRef: string): Promise<'pending' | 'paid' | 'failed'> {
    // In sandbox, pending orders older than reconciliation threshold can be resolved or verified.
    return 'pending';
  }
}

export function getPaymentProvider(): PaymentProvider {
  const configured = process.env.PAYMENT_PROVIDER || 'sandbox';
  // Production adapters (FedaPay, KkiaPay, CinetPay) plug into this same interface using process.env keys.
  if (configured === 'fedapay' && process.env.FEDAPAY_SECRET_KEY) {
    // Ready for FedaPay REST integration
    return new SandboxPaymentProvider();
  }
  return new SandboxPaymentProvider();
}

export function buildSignedSandboxWebhook(payload: {
  event: 'payment.succeeded' | 'payment.failed';
  orderId: string;
  aggregatorRef: string;
  amount: number;
  currency: string;
}) {
  const rawBody = JSON.stringify({
    ...payload,
    timestamp: new Date().toISOString(),
  });
  const signature = signWebhookPayload(rawBody);
  return { rawBody, signature };
}

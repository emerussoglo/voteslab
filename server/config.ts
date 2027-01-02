import crypto from 'node:crypto';
import { CONTACT_PHONE } from '../lib/constants.ts';
import { PAYMENT_COUNTRIES } from '../src/lib/paymentCountries.ts';

export const SITE_NAME = process.env.SITE_NAME || 'VotesLab';
export { CONTACT_PHONE };

function readCommissionPercent(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new Error(`${name} must be an integer between 0 and 100.`);
  }
  return value;
}

export const VOTE_COMMISSION_PERCENT = readCommissionPercent('VOTE_COMMISSION_PERCENT', 10);
export const TICKET_COMMISSION_PERCENT = readCommissionPercent('TICKET_COMMISSION_PERCENT', 8);
export const DONATION_COMMISSION_PERCENT = readCommissionPercent('DONATION_COMMISSION_PERCENT', 8);
export const PLATFORM_COMMISSION_BPS = VOTE_COMMISSION_PERCENT * 100;

const configuredVoteMinimum = Number(process.env.VOTE_MIN_AMOUNT ?? 500);
if (!Number.isSafeInteger(configuredVoteMinimum) || configuredVoteMinimum < 1) {
  throw new Error('VOTE_MIN_AMOUNT must be a positive integer in XOF.');
}
export const VOTE_MIN_AMOUNT = configuredVoteMinimum;

function readDurationMs(name: string, fallback: number): number {
  const configured = process.env.NODE_ENV === 'production' ? undefined : process.env[name];
  const value = Number(configured ?? fallback);
  if (!Number.isSafeInteger(value) || value < 60_000) {
    throw new Error(`${name} must be an integer of at least 60000 milliseconds.`);
  }
  return value;
}

export const SESSION_IDLE_TIMEOUT_MS = readDurationMs('SESSION_IDLE_TIMEOUT_MS', 48 * 60 * 60 * 1000);
export const SESSION_ACTIVITY_REFRESH_MS = readDurationMs('SESSION_ACTIVITY_REFRESH_MS', 10 * 60 * 1000);
if (SESSION_ACTIVITY_REFRESH_MS >= SESSION_IDLE_TIMEOUT_MS) {
  throw new Error('SESSION_ACTIVITY_REFRESH_MS must be shorter than SESSION_IDLE_TIMEOUT_MS.');
}
export const VOTE_WITHDRAWAL_COMMISSION_BPS = VOTE_COMMISSION_PERCENT * 100;
export const TICKET_WITHDRAWAL_COMMISSION_BPS = TICKET_COMMISSION_PERCENT * 100;

// In production, set SESSION_SECRET and use explicit service keys when external integrations require them.
const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export const SESSION_SECRET = process.env.SESSION_SECRET || ephemeralSecret;
const deriveServiceSecret = (purpose: string) =>
  crypto.createHmac('sha256', SESSION_SECRET).update(`voteslab:${purpose}:v1`).digest('hex');

export const TICKET_SIGNING_SECRET = process.env.TICKET_SIGNING_SECRET || deriveServiceSecret('tickets');
export const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || deriveServiceSecret('webhooks');
export const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || '';
export const ADMIN_NOTIFICATION_EMAIL =
  process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || 'contactvoteslab@gmail.com';

export function assertRuntimeSecrets(): void {
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be configured with at least 32 characters.');
  }
}

export interface CountryConfig {
  code: string;
  name: string;
  currency: 'XOF' | 'XAF' | 'NGN' | 'GHS' | 'KES' | 'TZS' | 'UGX' | 'RWF' | 'MZN' | 'MWK' | 'LSL' | 'SLL' | 'ETB' | 'ZMW';
  operators: { id: string; name: string; label: string }[];
  active: boolean;
}

const legacyCountries: CountryConfig[] = [
  {
    code: 'CI',
    name: "Côte d'Ivoire",
    currency: 'XOF',
    operators: [
      { id: 'wave', name: 'Wave', label: 'Wave CI' },
      { id: 'orange_money', name: 'Orange Money', label: 'Orange Money CI' },
      { id: 'mtn_momo', name: 'MTN MoMo', label: 'MTN Mobile Money CI' },
      { id: 'moov_money', name: 'Moov Money', label: 'Moov Money CI' },
    ],
    active: true,
  },
  {
    code: 'SN',
    name: 'Sénégal',
    currency: 'XOF',
    operators: [
      { id: 'wave', name: 'Wave', label: 'Wave Sénégal' },
      { id: 'orange_money', name: 'Orange Money', label: 'Orange Money SN' },
    ],
    active: true,
  },
  {
    code: 'BJ',
    name: 'Bénin',
    currency: 'XOF',
    operators: [
      { id: 'mtn_momo', name: 'MTN MoMo', label: 'MTN MoMo Bénin' },
      { id: 'moov_money', name: 'Moov Money', label: 'Moov Money Bénin' },
    ],
    active: true,
  },
  {
    code: 'TG',
    name: 'Togo',
    currency: 'XOF',
    operators: [
      { id: 'moov_money', name: 'Moov Money', label: 'Flooz / Moov Togo' },
      { id: 'mtn_momo', name: 'TMoney', label: 'Mixx by Yas / TMoney' },
    ],
    active: true,
  },
  {
    code: 'CM',
    name: 'Cameroun',
    currency: 'XAF',
    operators: [
      { id: 'orange_money', name: 'Orange Money', label: 'Orange Money CM' },
      { id: 'mtn_momo', name: 'MTN MoMo', label: 'MTN MoMo Cameroun' },
    ],
    active: true,
  },
  {
    code: 'BF',
    name: 'Burkina Faso',
    currency: 'XOF',
    operators: [
      { id: 'orange_money', name: 'Orange Money', label: 'Orange Money BF' },
      { id: 'moov_money', name: 'Moov Money', label: 'Moov Money BF' },
    ],
    active: true,
  },
];

const currencyByCode: Record<string, CountryConfig['currency']> = {
  CI: 'XOF', SN: 'XOF', TG: 'XOF', BJ: 'XOF', BF: 'XOF', ML: 'XOF', NE: 'XOF', GN: 'XOF',
  CM: 'XAF', GA: 'XAF', CD: 'XAF', CG: 'XAF',
  GH: 'GHS', NG: 'NGN', KE: 'KES', TZ: 'TZS', UG: 'UGX', RW: 'RWF',
  MZ: 'MZN', MW: 'MWK', LS: 'LSL', SL: 'SLL', ET: 'ETB', ZM: 'ZMW',
};

export const DEFAULT_COUNTRIES: CountryConfig[] = PAYMENT_COUNTRIES.map((country) => ({
  code: country.code,
  name: country.name,
  currency: currencyByCode[country.code] || 'XOF',
  operators: legacyCountries.find((item) => item.code === country.code)?.operators || [],
  active: true,
}));

DEFAULT_COUNTRIES.sort((a, b) => Number(b.code === 'BJ') - Number(a.code === 'BJ'));

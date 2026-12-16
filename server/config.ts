import crypto from 'node:crypto';

export const SITE_NAME = process.env.SITE_NAME || 'VotesLab';

// Ephemeral secure fallbacks for local/sandbox runtimes when env vars are unset.
// In production, set SESSION_SECRET, TICKET_SIGNING_SECRET, and WEBHOOK_SECRET in environment variables.
const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export const SESSION_SECRET = process.env.SESSION_SECRET || ephemeralSecret;
export const TICKET_SIGNING_SECRET = process.env.TICKET_SIGNING_SECRET || ephemeralSecret;
export const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || ephemeralSecret;
export const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || '';

export interface CountryConfig {
  code: string;
  name: string;
  currency: 'XOF' | 'XAF' | 'NGN' | 'GHS';
  operators: { id: string; name: string; label: string }[];
  active: boolean;
}

export const DEFAULT_COUNTRIES: CountryConfig[] = [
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

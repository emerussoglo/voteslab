const COUNTRY_NAMES: Record<string, string> = {
  CI: "Côte d'Ivoire",
  SN: 'Sénégal',
  BJ: 'Bénin',
  TG: 'Togo',
  CM: 'Cameroun',
  BF: 'Burkina Faso',
  ML: 'Mali',
  GN: 'Guinée',
};

export function countryName(code: string): string {
  return COUNTRY_NAMES[code] || code;
}

export function formatMoney(amount: number, currency = 'XOF'): string {
  const label = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(amount))} ${label}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.round(n));
}

export function formatDateShort(iso: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCountdown(endsAt: string): string {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (diff <= 0) return 'Clôturé';
  const days = Math.floor(diff / 86400_000);
  const hours = Math.floor((diff % 86400_000) / 3600_000);
  const mins = Math.floor((diff % 3600_000) / 60_000);
  if (days > 0) return `${days}j ${hours}h`;
  return `${hours}h ${mins}m`;
}

export function statusLabel(status: string): string {
  const map: Record<string, string> = {
    live: 'En cours',
    upcoming: 'À venir',
    ended: 'Terminé',
    draft: 'Brouillon',
    pending: 'En attente',
    rejected: 'Refusé',
    suspended: 'Suspendu',
    valid: 'Valide',
    used: 'Déjà utilisé',
    cancelled: 'Annulé',
    paid: 'Payé',
    failed: 'Échoué',
  };
  return map[status] || status;
}

export function typeLabel(type: string): string {
  if (type === 'vote') return 'e-vote';
  if (type === 'ticket') return 'e-ticket';
  return 'e-vote & e-ticket';
}

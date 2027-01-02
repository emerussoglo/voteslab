'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import { formatMoney } from '../lib/format';
import { Icon } from '../components/Icons';
import { PegtopLoader } from '../components/PegtopLoader';
import type { AppConfig } from '../components/PublicLayout';

interface DonationCampaignData {
  campaign: {
    id: string;
    slug: string;
    title: string;
    description: string;
    country: string;
    city: string;
    cover_image: string;
    currency: string;
    status: string;
    goal_amount: number | null;
    allow_custom_amount: number;
    raised_amount: number;
    donor_count: number;
  };
  suggestedAmounts: number[];
}

export const DonationPage: React.FC<{
  slug: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ slug, navigate }) => {
  const [data, setData] = useState<DonationCampaignData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [provider, setProvider] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<DonationCampaignData>(`/api/donations/${encodeURIComponent(slug)}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        if (result.suggestedAmounts[0]) setAmount(String(result.suggestedAmounts[0]));
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Cette campagne n’est pas disponible.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const event = data?.campaign;
  const donorName = anonymous ? 'Donateur anonyme' : `${firstName.trim()} ${lastName.trim()}`.trim();
  const progress = event?.goal_amount ? Math.min(100, Math.round(Number(event.raised_amount) / Number(event.goal_amount) * 100)) : 0;

  const refreshCampaign = async () => {
    const latest = await apiFetch<DonationCampaignData>(`/api/donations/${encodeURIComponent(slug)}`);
    setData((current) => current ? { ...latest, suggestedAmounts: current.suggestedAmounts } : latest);
  };

  useEffect(() => {
    if (!data || paid) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      apiFetch<DonationCampaignData>(`/api/donations/${encodeURIComponent(slug)}`)
        .then((latest) => {
          if (active) setData((current) => current ? { ...latest, suggestedAmounts: current.suggestedAmounts } : latest);
        })
        .catch((refreshError: unknown) => console.error('Could not refresh public donation campaign totals:', refreshError));
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [data, paid, slug]);

  const startDonation = async (submitEvent: React.FormEvent) => {
    submitEvent.preventDefault();
    if (!event) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<{
        orderId: string;
        instructions: string;
        provider: string;
        checkoutUrl?: string;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          type: 'donation',
          amount: Number(amount),
          donorName,
          anonymous,
          buyerName: donorName,
          phone,
          email,
          idempotencyKey: `don_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      if (result.provider === 'saspay' && !result.checkoutUrl) {
        throw new Error('La session SasPay a été créée sans adresse de paiement. Contactez le support.');
      }
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setOrderId(result.orderId);
      setProvider(result.provider);
      setInstructions(result.instructions);
      setPaymentFailed(false);
    } catch (err) {
      if (err instanceof ApiError && typeof err.details?.orderId === 'string') setOrderId(err.details.orderId);
      setError(err instanceof Error ? err.message : 'Le paiement n’a pas pu être démarré.');
    } finally {
      setBusy(false);
    }
  };

  const retryDonation = async () => {
    if (!orderId) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<{
        instructions?: string;
        provider?: string;
        checkoutUrl?: string;
      }>(`/api/orders/${encodeURIComponent(orderId)}/retry`, {
        method: 'POST',
        body: JSON.stringify({ phone, email, buyerName: donorName }),
      });
      if (result.provider === 'saspay' && !result.checkoutUrl) {
        throw new Error('La session SasPay a été créée sans adresse de paiement. Contactez le support.');
      }
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      setInstructions(result.instructions || '');
      setProvider(result.provider || '');
      setPaymentFailed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Le paiement n’a pas pu être relancé.');
    } finally {
      setBusy(false);
    }
  };

  const simulatePayment = async (outcome: 'succeeded' | 'failed') => {
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<{ status: string }>('/api/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ orderId, outcome }),
      });
      if (result.status === 'paid') {
        setPaid(true);
        await refreshCampaign().catch((refreshError: unknown) => {
          console.error('Donation confirmed but campaign refresh failed:', refreshError);
          setError('Votre don est confirmé, mais le total n’a pas pu être actualisé. Rechargez la page.');
        });
      } else {
        setPaymentFailed(true);
        setError('Le paiement a échoué. Réessayez depuis la page de paiement.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La confirmation du paiement a échoué.');
    } finally {
      setBusy(false);
    }
  };

  const shareUrl = typeof window === 'undefined' ? '' : window.location.href;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de copier le lien de partage.');
    }
  };

  if (loading) return <section className="section section-mist" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center' }}><PegtopLoader label="Chargement de la campagne…" /></section>;
  if (!event) {
    return <section className="section section-mist"><div className="container"><div className="vl-card" role="alert">{error || 'Campagne introuvable.'}</div></div></section>;
  }

  return (
    <section className="section section-mist" style={{ minHeight: '80vh' }}>
      <div className="container" style={{ maxWidth: 980 }}>
        <button type="button" className="btn btn-secondary btn-sm" style={{ marginBottom: 18 }} onClick={() => navigate('/evenements')}>← Tous les événements</button>
        <article className="vl-card" style={{ overflow: 'hidden', padding: 0 }}>
          <img src={event.cover_image} alt="" style={{ width: '100%', maxHeight: 420, objectFit: 'cover' }} />
          <div style={{ padding: 'clamp(20px, 5vw, 40px)' }}>
            <p className="dash-eyebrow">Campagne de dons</p>
            <h1>{event.title}</h1>
            <p className="text-soft" style={{ marginTop: 8 }}>{[event.city, event.country].filter(Boolean).join(' · ')}</p>
            <p style={{ whiteSpace: 'pre-wrap', marginTop: 22 }}>{event.description}</p>
            {event.goal_amount && (
              <div style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <strong>{formatMoney(Number(event.raised_amount), event.currency)} collectés</strong>
                  <span className="text-soft">Objectif : {formatMoney(Number(event.goal_amount), event.currency)} · {progress} %</span>
                </div>
                <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} style={{ height: 10, marginTop: 9, background: '#E8E6F0', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ width: `${progress}%`, height: '100%', background: 'var(--accent, #705797)', borderRadius: 99 }} />
                </div>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
              <span>{Number(event.donor_count)} donateur{Number(event.donor_count) === 1 ? '' : 's'}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void share()}><Icon name="share" size={15} /> {copied ? 'Lien copié' : 'Partager'}</button>
              <a className="btn btn-secondary btn-sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(shareUrl)}`}>WhatsApp</a>
            </div>

            <div style={{ borderTop: '1px solid var(--border, #e6e4ec)', marginTop: 28, paddingTop: 24 }}>
              {event.status === 'ended' ? (
                <div className="vl-card" style={{ padding: 20 }}>
                  <h2>Cette campagne est clôturée</h2>
                  <p className="text-soft">Les contributions ne sont plus acceptées. Merci à toutes les personnes qui ont participé.</p>
                </div>
              ) : paid ? (
                <div role="status" className="vl-card" style={{ padding: 20, color: 'var(--ok)' }}>
                  <h2>Merci pour votre don !</h2>
                  <p>Votre paiement est confirmé et votre contribution a été ajoutée à la campagne.</p>
                </div>
              ) : orderId ? (
                <div style={{ display: 'grid', gap: 12 }}>
                  <h2>Confirmez votre paiement</h2>
                  <p className="text-soft">{instructions}</p>
                  {provider === 'sandbox' && (
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void simulatePayment('succeeded')}>Simuler un paiement réussi</button>
                      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void simulatePayment('failed')}>Simuler un échec</button>
                    </div>
                  )}
                  {paymentFailed && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void retryDonation()}>Réessayer le don</button>}
                </div>
              ) : (
                <form onSubmit={startDonation} style={{ display: 'grid', gap: 14 }}>
                  <h2>Faire un don</h2>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {data.suggestedAmounts.map((suggested) => (
                      <button key={suggested} type="button" className={`filter-pill ${Number(amount) === suggested ? 'is-active' : ''}`} onClick={() => setAmount(String(suggested))}>
                        {formatMoney(suggested, event.currency)}
                      </button>
                    ))}
                  </div>
                  <label className="vl-field">
                    <span className="vl-label">Montant {event.allow_custom_amount ? '(FCFA)' : 'suggéré uniquement'}</span>
                    <input className="vl-input" type="number" required min={100} step={1} value={amount} readOnly={!event.allow_custom_amount} onChange={(change) => setAmount(change.target.value)} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <input type="checkbox" checked={anonymous} onChange={(change) => setAnonymous(change.target.checked)} />
                    Faire un don anonyme
                  </label>
                  {!anonymous && <>
                    <label className="vl-field"><span className="vl-label">Prénom</span><input className="vl-input" autoComplete="given-name" required value={firstName} onChange={(change) => setFirstName(change.target.value)} /></label>
                    <label className="vl-field"><span className="vl-label">Nom</span><input className="vl-input" autoComplete="family-name" required value={lastName} onChange={(change) => setLastName(change.target.value)} /></label>
                  </>}
                  {anonymous && <p className="text-soft">Votre email ne sera pas transmis à l’organisateur.</p>}
                  <label className="vl-field"><span className="vl-label">Téléphone (facultatif)</span><input className="vl-input" type="tel" autoComplete="tel" value={phone} onChange={(change) => setPhone(change.target.value)} /></label>
                  <label className="vl-field"><span className="vl-label">Email (obligatoire)</span><input className="vl-input" type="email" autoComplete="email" required value={email} onChange={(change) => setEmail(change.target.value)} /></label>
                  {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
                  <button type="submit" className="btn btn-primary" disabled={busy || !amount || Number(amount) < 100}>{busy ? 'Préparation du paiement…' : 'Procéder au paiement'}</button>
                </form>
              )}
              {error && orderId && (
                <div role="alert" style={{ color: 'var(--danger)', marginTop: 10 }}>
                  <p>{error}</p>
                  {error.includes('momentanément indisponible') && <button type="button" className="btn btn-secondary btn-sm" onClick={() => void retryDonation()}>Réessayer</button>}
                </div>
              )}
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};

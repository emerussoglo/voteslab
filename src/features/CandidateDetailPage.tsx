import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import { formatDateShort, formatMoney, formatNumber } from '../lib/format';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { ShareModal } from '../components/ShareModal';
import { PegtopLoader } from '../components/PegtopLoader';
import { CandidateAvatar } from '../components/UiHelpers';
import { NotFoundPage } from './StaticPages';

export interface CandidatePayload {
  event: {
    id: string;
    slug: string;
    title: string;
    country: string;
    city: string;
    status: string;
    ends_at: string;
    vote_price: number;
    currency: string;
    vote_mode?: 'free' | 'paid' | 'mixed';
    organization_name: string;
  };
  settings: {
    show_vote_counts: boolean;
    show_percentages: boolean;
    ranking_mode?: 'full' | 'top3' | 'none';
    results_timing?: 'live' | 'after_close';
    show_candidate_media: boolean;
    allow_candidate_share: boolean;
    allow_daily_free_vote: boolean;
    show_vote_price: boolean;
  };
  candidate: {
    id: string;
    number: string;
    name: string;
    bio: string;
    photo: string;
    video_url: string;
    slug: string;
    category_name: string;
    votes: number | null;
    percentage: number | null;
    rank?: number | null;
    total_candidates?: number;
    votes_to_next?: number | null;
  };
  votePacks: { id: string; quantity: number; price: number; label: string }[];
}

export const CandidateDetailPage: React.FC<{
  eventSlug: string;
  candidateSlug: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ eventSlug, candidateSlug, config, navigate }) => {
  const [data, setData] = useState<CandidatePayload | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Inline vote checkout states
  const [mode, setMode] = useState<'paid' | 'free'>('paid');
  const [quantity, setQuantity] = useState<number>(20);
  const [step, setStep] = useState<'select' | 'payment' | 'waiting' | 'failed' | 'success'>('select');
  const [phone, setPhone] = useState('');
  const [buyerFirstName, setBuyerFirstName] = useState('');
  const [buyerLastName, setBuyerLastName] = useState('');
  const [email, setEmail] = useState('');
  const [provider, setProvider] = useState('');
  const [loading, setLoading] = useState(false);
  const [voteError, setVoteError] = useState('');
  const [orderId, setOrderId] = useState('');
  const [aggregatorRef, setAggregatorRef] = useState('');
  const [instructions, setInstructions] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `vote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  // Captcha for free votes
  const [captchaA] = useState(() => Math.floor(Math.random() * 5) + 2);
  const [captchaB] = useState(() => Math.floor(Math.random() * 5) + 1);
  const [captchaInput, setCaptchaInput] = useState('');
  const [freeSuccessMsg, setFreeSuccessMsg] = useState('');

  const load = useCallback(() => {
    setPageLoading(true);
    apiFetch<CandidatePayload>(`/api/events/${eventSlug}/candidates/${candidateSlug}`)
      .then((res) => {
        setData(res);
        setError('');
        setNotFound(false);
        document.title = `${res.candidate.name} — ${res.event.title} | ${config.siteName}`;
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setData(null);
          setNotFound(true);
          return;
        }
        setError((err as Error).message);
      })
      .finally(() => setPageLoading(false));
  }, [eventSlug, candidateSlug, config.siteName]);

  useEffect(() => {
    setData(null);
    setPageLoading(true);
    setError('');
    setNotFound(false);
    load();
  }, [load]);

  const initCandRef = React.useRef<string>('');

  // Initialize the default mode and pack once per candidate.
  useEffect(() => {
    if (!data || initCandRef.current === data.candidate.id) return;
    initCandRef.current = data.candidate.id;
    const vm = data.event.vote_mode || (data.settings.allow_daily_free_vote ? 'mixed' : 'paid');
    setMode(vm === 'free' ? 'free' : 'paid');
    if (data.votePacks.length > 0) {
      const preferred = data.votePacks.find((p) => p.quantity === 20) || data.votePacks[Math.min(1, data.votePacks.length - 1)];
      if (preferred) setQuantity(preferred.quantity);
    }
  }, [data]);

  // Poll order status when waiting for webhook confirmation
  useEffect(() => {
    if (step !== 'waiting' || !orderId) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ order: { status: string } }>(`/api/orders/${orderId}`);
        if (res.order.status === 'paid') {
          setStep('success');
          load();
        } else if (res.order.status === 'failed') {
          setStep('failed');
        }
      } catch {
        // ignore transient polling error
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [step, orderId, load]);

  if (notFound) {
    return <NotFoundPage navigate={navigate} />;
  }

  if (error) {
    return (
      <section className="section section-paper">
        <div className="container" style={{ textAlign: 'center', padding: 48 }}>
          <h2>Impossible de charger ce candidat</h2>
          <p className="text-soft" style={{ marginTop: 8, marginBottom: 24 }}>{error}</p>
          <button type="button" className="btn btn-secondary" style={{ marginRight: 10 }} onClick={load}>
            Réessayer
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/e/${eventSlug}`)}>
            Retour à l’événement
          </button>
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="section section-mist" style={{ minHeight: '78vh', display: 'grid', placeItems: 'center' }}>
        <PegtopLoader label={pageLoading ? 'Chargement du candidat…' : 'Chargement en cours…'} />
      </section>
    );
  }

  const { event, settings, candidate, votePacks } = data;
  const voteMode: 'free' | 'paid' | 'mixed' = event.vote_mode || (settings.allow_daily_free_vote ? 'mixed' : 'paid');
  const canPaid = voteMode !== 'free';
  const canFree = voteMode === 'free' || (voteMode === 'mixed' && settings.allow_daily_free_vote);

  const quickPacks =
    votePacks.length > 0
      ? votePacks.slice(0, 4).map((p) => p.quantity)
      : [5, 10, 20, 50];

  const totalAmount = quantity * event.vote_price;
  const buyerName = `${buyerFirstName.trim()} ${buyerLastName.trim()}`.trim();
  const firstName = candidate.name.split(' ')[0] || candidate.name;
  const shareUrl = `${window.location.origin}/e/${event.slug}/c/${candidate.slug}`;
  const waText = encodeURIComponent(`Soutenez ${candidate.name} (N°${candidate.number}) sur ${event.title} : ${shareUrl}`);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoteError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        orderId: string;
        aggregatorRef: string;
        instructions: string;
        provider: string;
        checkoutUrl?: string;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          type: 'vote',
          candidateId: candidate.id,
          quantity,
          buyerName,
          phone,
          email,
          idempotencyKey,
        }),
      });
      if (res.provider === 'saspay' && !res.checkoutUrl) {
        throw new Error('La session SasPay a été créée sans adresse de paiement. Contactez le support.');
      }
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setOrderId(res.orderId);
      setAggregatorRef(res.aggregatorRef);
      setInstructions(res.instructions);
      setProvider(res.provider);
      setStep('waiting');
    } catch (err) {
      if (err instanceof ApiError && typeof err.details?.orderId === 'string') setOrderId(err.details.orderId);
      setVoteError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const simulateSandboxWebhook = async (outcome: 'succeeded' | 'failed') => {
    if (!orderId) return;
    setLoading(true);
    setVoteError('');
    try {
      const res = await apiFetch<{ status: string }>('/api/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ orderId, outcome }),
      });
      if (res.status === 'paid') {
        setStep('success');
        load();
      } else {
        setStep('failed');
      }
    } catch (err) {
      setVoteError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!orderId) {
      setStep('payment');
      return;
    }
    setLoading(true);
    setVoteError('');
    try {
      const res = await apiFetch<{ aggregatorRef: string; instructions: string; provider: string; checkoutUrl?: string }>(`/api/orders/${orderId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ phone, email, buyerName }),
      });
      if (res.provider === 'saspay' && !res.checkoutUrl) {
        throw new Error('La session SasPay a été créée sans adresse de paiement. Contactez le support.');
      }
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      setAggregatorRef(res.aggregatorRef);
      setInstructions(res.instructions);
      setProvider(res.provider);
      setStep('waiting');
    } catch (err) {
      setVoteError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitFree = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoteError('');
    setLoading(true);
    try {
      let deviceToken = localStorage.getItem('vl_device_fp');
      if (!deviceToken) {
        deviceToken = Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('vl_device_fp', deviceToken);
      }
      const res = await apiFetch<{ message: string }>('/api/votes/free', {
        method: 'POST',
        body: JSON.stringify({
          eventId: event.id,
          candidateId: candidate.id,
          captchaAnswer: Number(captchaInput),
          captchaExpected: captchaA + captchaB,
          deviceToken,
        }),
      });
      setFreeSuccessMsg(res.message);
      setStep('success');
      load();
    } catch (err) {
      setVoteError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const resetVoteFlow = () => {
    setStep('select');
    setOrderId('');
    setVoteError('');
    setFreeSuccessMsg('');
    setIdempotencyKey(`vote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  };

  const rankLabel =
    candidate.rank !== null && candidate.rank !== undefined
      ? candidate.rank === 1
        ? '1re place · En tête'
        : `${candidate.rank}e place`
      : null;

  return (
    <section className="section section-mist" style={{ minHeight: '78vh', paddingTop: 28 }}>
      <div className="container">
        <div style={{ marginBottom: 22 }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: 'var(--text-soft)', padding: '6px 0', minHeight: 36, fontSize: '0.88rem' }}
            onClick={() => navigate(`/e/${event.slug}`)}
          >
            ← Retour à {event.title}
          </button>
        </div>

        <div className="vl-cand-detail-grid">
          {/* Col 1 : Poster Portrait encadré */}
          <div className="vl-cand-poster">
            <div className="vl-cand-poster-frame">
              <CandidateAvatar photo={candidate.photo} name={candidate.name} size={360} borderRadius="0" />
              <div className="vl-vote-card-overlays">
                <span className="vl-card-status-chip tabular-nums">N°{candidate.number}</span>
                {candidate.rank !== null && candidate.rank !== undefined && (
                  <span className={`vl-card-price-chip tabular-nums ${candidate.rank === 1 ? 'is-blue' : ''}`}>
                    #{candidate.rank}
                  </span>
                )}
              </div>
              <div
                style={{
                  position: 'absolute',
                  inset: 'auto 0 0 0',
                  padding: '32px 14px 12px',
                  background: 'linear-gradient(to top, rgba(10, 12, 16, 0.88), transparent)',
                  color: '#FFFFFF',
                }}
              >
                <div style={{ fontSize: '0.75rem', opacity: 0.78, fontWeight: 600 }}>
                  {event.organization_name}
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: 1 }}>
                  {candidate.category_name}
                </div>
              </div>
            </div>
          </div>

          {/* Col 2 : Identité, statistiques en direct & partage */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 12px',
                  borderRadius: 999,
                  backgroundColor: candidate.rank === 1 ? 'var(--accent-tint)' : 'var(--paper)',
                  border: '1px solid var(--line)',
                  color: candidate.rank === 1 ? 'var(--accent-ink)' : 'var(--text-soft)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  marginBottom: 12,
                }}
              >
                <span>
                  {rankLabel || `Candidat N°${candidate.number}`}
                  {candidate.percentage !== null ? ` · ${candidate.percentage}% des voix` : ''}
                </span>
              </div>

              <h1 style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.55rem)', lineHeight: 1.06, textWrap: 'balance' }}>
                {candidate.name}
              </h1>

              <div style={{ marginTop: 8, fontSize: '0.9rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                N°{candidate.number} · {event.title} · {event.city}
              </div>
            </div>

            <p className="text-soft" style={{ fontSize: '0.96rem', lineHeight: 1.65 }}>
              {candidate.bio || `Soutenez ${candidate.name} dans la catégorie ${candidate.category_name}.`}
            </p>

            {(candidate.votes !== null || candidate.votes_to_next !== null || candidate.percentage !== null) && (
              <div className="vl-cand-stat-grid">
                {candidate.votes !== null ? (
                  <div className="vl-cand-stat-tile">
                    <div className="text-soft" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Votes reçus</div>
                    <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: 4, color: 'var(--ink)' }}>
                      {formatNumber(candidate.votes)}
                    </div>
                  </div>
                ) : candidate.percentage !== null ? (
                  <div className="vl-cand-stat-tile">
                    <div className="text-soft" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Part des voix</div>
                    <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: 4, color: 'var(--accent)' }}>
                      {candidate.percentage}%
                    </div>
                  </div>
                ) : null}

                {candidate.rank !== null && candidate.rank !== undefined && candidate.rank > 1 && candidate.votes_to_next !== null && candidate.votes_to_next !== undefined ? (
                  <div className="vl-cand-stat-tile">
                    <div className="text-soft" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                      Écart avec la {candidate.rank - 1}e place
                    </div>
                    <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: 4, color: 'var(--ink)' }}>
                      {candidate.votes_to_next === 0 ? 'Égalité' : `-${formatNumber(candidate.votes_to_next)}`}
                    </div>
                  </div>
                ) : candidate.percentage !== null && candidate.votes !== null ? (
                  <div className="vl-cand-stat-tile">
                    <div className="text-soft" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Part des voix</div>
                    <div className="tabular-nums" style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: 4, color: 'var(--accent)' }}>
                      {candidate.percentage}%
                    </div>
                  </div>
                ) : settings.show_vote_price && event.vote_mode !== 'free' ? (
                  <div className="vl-cand-stat-tile">
                    <div className="text-soft" style={{ fontSize: '0.78rem', fontWeight: 600 }}>Tarif par vote</div>
                    <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 6, color: 'var(--ink)' }}>
                      {formatMoney(event.vote_price, event.currency)}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {settings.results_timing === 'after_close' && event.status !== 'ended' && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  backgroundColor: 'var(--paper)',
                  border: '1px solid var(--line)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: '0.84rem',
                  color: 'var(--text-soft)',
                  fontWeight: 600,
                }}
              >
                <Icon name="lock" size={16} />
                <span>Les compteurs et le classement sont masqués jusqu’à la clôture.</span>
              </div>
            )}

            {settings.allow_candidate_share && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                <a
                  href={`https://wa.me/?text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                  style={{ backgroundColor: 'var(--paper)' }}
                >
                  WhatsApp
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ backgroundColor: 'var(--paper)' }}
                  onClick={handleCopy}
                >
                  {copied ? 'Lien copié !' : 'Copier le lien'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ backgroundColor: 'var(--paper)' }}
                  onClick={() => setShareOpen(true)}
                >
                  <Icon name="share" size={15} /> Carte visuelle
                </button>
              </div>
            )}
          </div>

          {/* Col 3 : Carte de vote directe intégrée */}
          <div className="vl-checkout-card">
            {event.status !== 'live' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', padding: '12px 4px' }}>
                <div className="pill-badge pill-neutral" style={{ margin: '0 auto' }}>
                  {event.status === 'ended' ? 'Votes clôturés' : 'Vote bientôt ouvert'}
                </div>
                <h3 style={{ fontSize: '1.2rem' }}>
                  {event.status === 'ended'
                    ? 'Cette session de vote est terminée'
                    : `Ouverture prochainement`}
                </h3>
                <p className="text-soft" style={{ fontSize: '0.88rem' }}>
                  {event.status === 'ended'
                    ? 'Consultez le classement officiel et les résultats publiés sur la page de l’événement.'
                    : `Clôture prévue le ${formatDateShort(event.ends_at)}.`}
                </p>
                <button type="button" className="btn btn-dark" onClick={() => navigate(`/e/${event.slug}`)}>
                  Voir l&apos;événement
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <h2 style={{ fontSize: '1.28rem', fontWeight: 800 }}>Voter pour {firstName}</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)', marginTop: 3 }} className="tabular-nums">
                    {voteMode === 'free'
                      ? 'Vote gratuit · 1 vote par jour'
                      : `${formatMoney(event.vote_price, event.currency)} le vote · Mobile Money & Carte`}
                  </div>
                </div>

                {canPaid && canFree && step === 'select' && (
                  <div style={{ display: 'flex', gap: 6, padding: 4, borderRadius: 14, backgroundColor: 'var(--mist)' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${mode === 'paid' ? 'btn-dark' : ''}`}
                      style={{
                        flex: 1,
                        minHeight: 36,
                        backgroundColor: mode === 'paid' ? 'var(--ink)' : 'transparent',
                        color: mode === 'paid' ? 'var(--paper)' : 'var(--text-soft)',
                      }}
                      onClick={() => {
                        setMode('paid');
                        setVoteError('');
                      }}
                    >
                      Packs de votes
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${mode === 'free' ? 'btn-dark' : ''}`}
                      style={{
                        flex: 1,
                        minHeight: 36,
                        backgroundColor: mode === 'free' ? 'var(--ink)' : 'transparent',
                        color: mode === 'free' ? 'var(--paper)' : 'var(--text-soft)',
                      }}
                      onClick={() => {
                        setMode('free');
                        setVoteError('');
                      }}
                    >
                      Vote gratuit
                    </button>
                  </div>
                )}

                {voteError && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 14,
                      backgroundColor: 'var(--danger-tint)',
                      color: 'var(--danger)',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                    }}
                  >
                    {voteError}
                    {orderId && voteError.includes('momentanément indisponible') && (
                      <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} onClick={() => void handleRetryPayment()}>
                        Réessayer
                      </button>
                    )}
                  </div>
                )}

                {step === 'select' && mode === 'paid' && canPaid && (
                  <>
                    <div className="vl-pack-grid">
                      {quickPacks.map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          className={`vl-pack-chip tabular-nums ${quantity === qty ? 'is-active' : ''}`}
                          onClick={() => setQuantity(qty)}
                        >
                          {qty}
                        </button>
                      ))}
                    </div>

                    <div className="vl-stepper">
                      <span style={{ fontSize: '0.86rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                        Autre nombre
                      </span>
                      <div className="vl-stepper-controls">
                        <button
                          type="button"
                          aria-label="Diminuer le nombre de votes"
                          className="vl-stepper-btn"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          aria-label="Quantité de votes"
                          min={1}
                          max={5000}
                          className="vl-stepper-input tabular-nums"
                          value={quantity}
                          onChange={(e) => setQuantity(Math.min(5000, Math.max(1, Number(e.target.value) || 1)))}
                        />
                        <button
                          type="button"
                          aria-label="Augmenter le nombre de votes"
                          className="vl-stepper-btn is-plus"
                          onClick={() => setQuantity((q) => Math.min(5000, q + 1))}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-soft)' }}>
                        <span className="tabular-nums">
                          {quantity} {quantity > 1 ? 'votes' : 'vote'} × {formatMoney(event.vote_price, event.currency)}
                        </span>
                        <span className="tabular-nums" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                          {formatMoney(totalAmount, event.currency)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', color: 'var(--text-soft)' }}>
                        <span>Frais de paiement</span>
                        <span>affichés sur le checkout</span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingTop: 10,
                          marginTop: 4,
                          borderTop: '1px solid var(--line)',
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>Sous-total</span>
                        <strong className="tabular-nums" style={{ fontSize: '1.22rem', color: 'var(--ink)' }}>
                          {formatMoney(totalAmount, event.currency)}
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: '100%', justifyContent: 'space-between', padding: '12px 18px' }}
                      onClick={() => {
                        setVoteError('');
                        setStep('payment');
                      }}
                    >
                      <span>Continuer vers le paiement</span>
                      <Icon name="arrowRight" size={17} />
                    </button>
                  </>
                )}

                {step === 'select' && (mode === 'free' || !canPaid) && canFree && (
                  <form onSubmit={handleSubmitFree} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <p className="text-soft" style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                      Accordez gratuitement <strong>1 vote aujourd&apos;hui</strong> à {candidate.name}.
                    </p>
                    <div className="vl-field">
                      <label className="vl-label" htmlFor="cand-free-captcha" style={{ fontSize: '0.84rem' }}>
                        Vérification rapide : combien font {captchaA} + {captchaB} ?
                      </label>
                      <input
                        id="cand-free-captcha"
                        type="number"
                        required
                        className="vl-input tabular-nums"
                        style={{ minHeight: 42 }}
                        placeholder="Votre réponse"
                        value={captchaInput}
                        onChange={(e) => setCaptchaInput(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      {loading && <span className="btn-spinner" />}
                      Valider mon vote gratuit
                    </button>
                  </form>
                )}

                {step === 'payment' && (
                  <form onSubmit={handleSubmitPaid} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: 0, minHeight: 32, fontSize: '0.84rem', color: 'var(--text-soft)' }}
                        onClick={() => {
                          setVoteError('');
                          setStep('select');
                        }}
                      >
                        ← Modifier ({quantity} votes)
                      </button>
                      <span className="pill-badge pill-accent tabular-nums">
                        {formatMoney(totalAmount, event.currency)}
                      </span>
                    </div>

                    <div className="vl-field">
                      <label className="vl-label" htmlFor="cand-first-name" style={{ fontSize: '0.84rem' }}>
                        Prénom
                      </label>
                      <input
                        id="cand-first-name"
                        type="text"
                        required
                        autoComplete="given-name"
                        className="vl-input"
                        style={{ minHeight: 42 }}
                        value={buyerFirstName}
                        onChange={(e) => setBuyerFirstName(e.target.value)}
                      />
                    </div>

                    <div className="vl-field">
                      <label className="vl-label" htmlFor="cand-last-name" style={{ fontSize: '0.84rem' }}>
                        Nom
                      </label>
                      <input
                        id="cand-last-name"
                        type="text"
                        required
                        autoComplete="family-name"
                        className="vl-input"
                        style={{ minHeight: 42 }}
                        value={buyerLastName}
                        onChange={(e) => setBuyerLastName(e.target.value)}
                      />
                    </div>

                    <div className="vl-field">
                      <label className="vl-label" htmlFor="cand-phone" style={{ fontSize: '0.84rem' }}>
                        Téléphone (facultatif)
                      </label>
                      <input
                        id="cand-phone"
                        type="tel"
                        autoComplete="tel"
                        className="vl-input"
                        style={{ minHeight: 42 }}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>

                    <div className="vl-field">
                      <label className="vl-label" htmlFor="cand-email" style={{ fontSize: '0.84rem' }}>
                        E-mail (obligatoire)
                      </label>
                      <input
                        id="cand-email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="nom@exemple.com"
                        className="vl-input"
                        style={{ minHeight: 42 }}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
                      {loading && <span className="btn-spinner" />}
                      {loading ? 'Préparation du paiement…' : 'Procéder au paiement'}
                    </button>
                  </form>
                )}

                {step === 'waiting' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 16,
                        backgroundColor: 'var(--mist)',
                        border: '1px solid var(--line)',
                        textAlign: 'center',
                      }}
                    >
                      <div className="pill-badge pill-warn" style={{ marginBottom: 8 }}>
                        En attente de confirmation
                      </div>
                      <h3 style={{ fontSize: '1.05rem' }}>Confirmation du paiement</h3>
                      <p className="text-soft" style={{ marginTop: 6, fontSize: '0.85rem' }}>
                        {instructions}
                      </p>
                      <div style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                        Réf : <strong className="tabular-nums">{aggregatorRef}</strong>
                      </div>
                    </div>

                    {provider === 'sandbox' && <div
                      style={{
                        padding: 14,
                        borderRadius: 16,
                        border: '1px dashed var(--accent)',
                        backgroundColor: 'var(--accent-tint)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--accent-ink)' }}>
                        Mode Sandbox : simulation de la confirmation de paiement
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={loading}
                          onClick={() => simulateSandboxWebhook('succeeded')}
                        >
                          {loading && <span className="btn-spinner" />}
                          Simuler succès
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={loading}
                          onClick={() => simulateSandboxWebhook('failed')}
                        >
                          Simuler échec
                        </button>
                      </div>
                    </div>}
                  </div>
                )}

                {step === 'failed' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 16,
                        backgroundColor: 'var(--danger-tint)',
                        border: '1px solid var(--danger)',
                        color: 'var(--danger)',
                        fontSize: '0.86rem',
                      }}
                    >
                      <strong>Paiement non validé.</strong> Votre sélection de {quantity} votes est conservée.
                    </div>
                    <button type="button" className="btn btn-primary" disabled={loading} onClick={() => handleRetryPayment()}>
                      {loading && <span className="btn-spinner" />}
                      Réessayer le paiement
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep('payment')}>
                      Modifier mes coordonnées
                    </button>
                  </div>
                )}

                {step === 'success' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, textAlign: 'center' }}>
                    <div
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: '50%',
                        backgroundColor: 'var(--ok-tint)',
                        color: 'var(--ok)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto',
                      }}
                    >
                      <Icon name="check" size={26} />
                    </div>
                    <h3 style={{ fontSize: '1.15rem' }}>
                      {mode === 'free' ? 'Vote gratuit enregistré !' : 'Votes confirmés !'}
                    </h3>
                    <p className="text-soft" style={{ fontSize: '0.88rem' }}>
                      {freeSuccessMsg || `${quantity} vote${quantity > 1 ? 's' : ''} ajouté${quantity > 1 ? 's' : ''} pour ${candidate.name}.`}
                    </p>
                    <button type="button" className="btn btn-primary" onClick={() => setShareOpen(true)}>
                      <Icon name="share" size={16} /> Partager mon soutien
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={resetVoteFlow}>
                      Voter à nouveau
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {shareOpen && (
        <ShareModal
          title={candidate.name}
          url={`/e/${event.slug}/c/${candidate.slug}`}
          candidateInfo={{
            name: candidate.name,
            number: candidate.number,
            category: candidate.category_name,
            eventTitle: event.title,
            photo: candidate.photo,
          }}
          siteName={config.siteName}
          onClose={() => setShareOpen(false)}
        />
      )}
    </section>
  );
};

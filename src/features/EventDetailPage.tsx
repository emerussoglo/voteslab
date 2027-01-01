import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import { countryName, formatDateShort, formatMoney, formatNumber, statusLabel } from '../lib/format';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { ShareModal } from '../components/ShareModal';
import { PegtopLoader } from '../components/PegtopLoader';
import { CandidateAvatar, OrgAvatar } from '../components/UiHelpers';
import { VoteDrawer } from '../components/VoteDrawer';
import { NotFoundPage } from './StaticPages';

export interface EventDetailPayload {
  event: {
    id: string;
    slug: string;
    title: string;
    description: string;
    organization_id?: string;
    organization_slug?: string;
    organization_name: string;
    organization_logo?: string;
    country: string;
    city: string;
    category_tag: string;
    type: string;
    status: string;
    starts_at: string;
    ends_at: string;
    cover_image: string;
    vote_price: number;
    currency: string;
    vote_mode?: 'free' | 'paid' | 'mixed';
    visibility?: string;
    rules_text?: string;
    venue?: string;
    address?: string;
    badge_enabled?: number;
    stage_mode: string;
    current_stage: string;
    jury_weight_pct: number;
    total_votes: number | null;
    voter_count: number | null;
  };
  settings: {
    show_vote_counts: boolean;
    show_percentages: boolean;
    ranking_mode: 'full' | 'top3' | 'none';
    results_timing: 'live' | 'after_close';
    show_total_votes: boolean;
    show_voter_count: boolean;
    show_countdown: boolean;
    show_candidate_media: boolean;
    show_sponsors: boolean;
    show_live_feed: boolean;
    show_participation_gauge: boolean;
    allow_candidate_share: boolean;
    show_vote_price: boolean;
    enable_final_results_page: boolean;
    allow_daily_free_vote: boolean;
    vote_target_goal: number;
  };
  categories: { id: string; name: string; description: string }[];
  candidates: {
    id: string;
    category_id: string;
    number: string;
    name: string;
    bio: string;
    photo: string;
    video_url: string;
    slug: string;
    votes: number | null;
    percentage: number | null;
    rank: number | null;
  }[];
  leaderboard: EventDetailPayload['candidates'];
  votePacks: { id: string; quantity: number; price: number; label: string }[];
  ticketTypes: { id: string; name: string; description: string; price: number; remaining: number; stock: number }[];
  sponsors: { id: string; name: string; logo_text: string; link?: string | null; tier: string }[];
  liveFeed: { id: string; quantity: number; source: string; country: string; created_at: string; candidate_name: string }[];
}

function getCountdownParts(endsAt: string, nowMs: number) {
  const diff = Math.max(0, new Date(endsAt).getTime() - nowMs);
  const days = Math.floor(diff / 86400_000);
  const hours = Math.floor((diff % 86400_000) / 3600_000);
  const mins = Math.floor((diff % 3600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1000);
  return {
    expired: diff <= 0,
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    mins: String(mins).padStart(2, '0'),
    secs: String(secs).padStart(2, '0'),
  };
}

function formatEndDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const datePart = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const timePart = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${datePart}, ${timePart}`;
}

export const EventDetailPage: React.FC<{
  slug: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ slug, config, navigate }) => {
  const [data, setData] = useState<EventDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'candidates' | 'categories' | 'about' | 'tickets' | 'sponsors'>('candidates');
  const [catFilter, setCatFilter] = useState('all');
  const [candSearch, setCandSearch] = useState('');
  const [descExpanded, setDescExpanded] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [copiedCandidateId, setCopiedCandidateId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const loadedSlugRef = useRef<string | null>(null);

  const [votingCandidate, setVotingCandidate] = useState<EventDetailPayload['candidates'][number] | null>(null);
  const [shareTarget, setShareTarget] = useState<{
    title: string;
    url: string;
    candidateInfo?: { name: string; number: string; category: string; eventTitle: string; photo: string };
  } | null>(null);

  const load = useCallback(
    () => {
      setLoading(true);
      const req = apiFetch<EventDetailPayload>(`/api/events/${slug}`);
      req
        .then((res) => {
          setData(res);
          setError('');
          setNotFound(false);
          document.title = `${res.event.title} — ${config.siteName}`;
          if (res.event.type === 'ticket') {
            setTab('tickets');
          }
        })
        .catch((err) => {
          if (err instanceof ApiError && err.status === 404) {
            setNotFound(true);
            setData(null);
            return;
          }
          setError((err as Error).message);
        })
        .finally(() => setLoading(false));
    },
    [slug, config.siteName]
  );

  useEffect(() => {
    const isNewSlug = loadedSlugRef.current !== slug;
    if (isNewSlug) {
      loadedSlugRef.current = slug;
      setData(null);
      setLoading(true);
      setError('');
      setNotFound(false);
      setTab('candidates');
      setDescExpanded(false);
      setPosterOpen(false);
      load();
    } else {
      load();
    }
  }, [slug, load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!posterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPosterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [posterOpen]);

  const handleCopyCandidateLink = (candId: string, candSlug: string) => {
    const fullUrl = `${window.location.origin}/e/${slug}/c/${candSlug}`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedCandidateId(candId);
    window.setTimeout(() => {
      setCopiedCandidateId((cur) => (cur === candId ? null : cur));
    }, 2000);
  };

  if (notFound) {
    return <NotFoundPage navigate={navigate} />;
  }

  if (error) {
    return (
      <section className="section section-paper">
        <div className="container" style={{ textAlign: 'center', padding: 48 }}>
          <h2>Impossible de charger cet événement</h2>
          <p className="text-soft" style={{ marginTop: 8, marginBottom: 24 }}>{error}</p>
          <button type="button" className="btn btn-secondary" style={{ marginRight: 10 }} onClick={load}>
            Réessayer
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/evenements')}>
            Voir tous les événements
          </button>
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="section section-paper" style={{ minHeight: '68vh', display: 'grid', placeItems: 'center' }}>
        <PegtopLoader label={loading ? 'Chargement de l’événement…' : 'Chargement en cours…'} />
      </section>
    );
  }

  const { event, settings, categories, candidates, leaderboard, votePacks, ticketTypes, sponsors, liveFeed } = data;
  const isTicketOnly = event.type === 'ticket';

  const filteredCandidates = candidates.filter((c) => {
    if (catFilter !== 'all' && c.category_id !== catFilter) return false;
    if (candSearch.trim()) {
      const q = candSearch.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.number.toLowerCase().includes(q);
    }
    return true;
  });

  const gaugePct =
    event.total_votes !== null && settings.vote_target_goal > 0
      ? Math.min(100, Math.round((event.total_votes / settings.vote_target_goal) * 100))
      : 0;

  const countdown = getCountdownParts(event.ends_at, nowMs);
  const hasLongDesc = event.description && event.description.length > 180;
  const displayedDesc =
    !hasLongDesc || descExpanded ? event.description : `${event.description.slice(0, 178).trim()}...`;

  const priceDisplay = isTicketOnly
    ? 'Billetterie QR'
    : event.vote_mode === 'free'
    ? 'Gratuit'
    : formatMoney(event.vote_price, event.currency);

  return (
    <div>
      {/* Top Overview Band */}
      <section className="section section-paper" style={{ paddingTop: 22, paddingBottom: 28 }}>
        <div className="container">
          <div style={{ marginBottom: 14 }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ color: 'var(--text-soft)', paddingLeft: 0, minHeight: 34, fontSize: '0.88rem' }}
              onClick={() => navigate('/evenements')}
            >
              <Icon name="arrowLeft" size={16} />
              <span>{isTicketOnly ? 'Retour aux événements' : 'Retour aux concours'}</span>
            </button>
          </div>

          {/* Rounded Hero Poster Card */}
          <div className="vl-event-hero-card">
            <img
              src={event.cover_image}
              alt={event.title}
              className="vl-event-hero-bg"
              referrerPolicy="no-referrer"
            />
            <div className="vl-event-hero-scrim" aria-hidden="true" />

            <button
              type="button"
              className="vl-poster-btn"
              onClick={() => setPosterOpen(true)}
            >
              <Icon name="maximize" size={14} />
              <span>Voir l&apos;affiche</span>
            </button>

            <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <span className={`vl-card-status-chip ${event.status === 'live' ? 'is-live' : ''}`}>
                  {event.status === 'live' && <span className="live-dot" />}
                  <span>{statusLabel(event.status)}</span>
                </span>
                <span
                  className="vl-card-status-chip"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    color: 'var(--ink)',
                    textTransform: 'none',
                    letterSpacing: 0,
                  }}
                >
                  Du {formatDateShort(event.starts_at)} au {formatDateShort(event.ends_at)}
                </span>
                {!isTicketOnly && event.vote_mode === 'free' && (
                  <span className="vl-card-status-chip" style={{ backgroundColor: 'rgba(138,76,243,0.9)' }}>
                    Vote gratuit
                  </span>
                )}
                {!isTicketOnly && event.vote_mode === 'mixed' && (
                  <span className="vl-card-status-chip" style={{ backgroundColor: 'rgba(138,76,243,0.9)' }}>
                    Gratuit &amp; Payant
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: 'clamp(1.65rem, 3.4vw, 2.5rem)', color: '#FFFFFF', maxWidth: 820, margin: 0 }}>
                {event.title}
              </h1>
            </div>
          </div>

          {/* 2-Column Info + 2x2 Stats Grid */}
          <div className="vl-event-overview-grid">
            <div>
              <p className="text-soft" style={{ fontSize: '0.96rem', lineHeight: 1.66 }}>
                {displayedDesc}
              </p>
              {hasLongDesc && (
                <button
                  type="button"
                  className="vl-testimonial-more"
                  style={{ marginTop: 6 }}
                  onClick={() => setDescExpanded((v) => !v)}
                >
                  {descExpanded ? 'Voir moins' : 'Voir plus'}
                </button>
              )}

              <div
                style={{
                  marginTop: 18,
                  paddingTop: 16,
                  borderTop: '1px solid var(--line)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const organizer = event.organization_slug || event.organization_id;
                    if (organizer) navigate(`/organisateur/${organizer}`);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 12,
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: event.organization_id ? 'pointer' : 'default',
                    textAlign: 'left',
                  }}
                >
                  <OrgAvatar logo={event.organization_logo} name={event.organization_name} size={40} />
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', color: '#7D8594', textTransform: 'uppercase' }}>
                      Organisateur
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink)' }}>
                      {event.organization_name}
                    </div>
                  </div>
                </button>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {event.badge_enabled === 1 && event.type !== 'donation' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: 11, minHeight: 38 }}
                      onClick={() => navigate(`/e/${event.slug}/billets/badge`)}
                    >
                      Créer mon badge J’y serai
                    </button>
                  )}
                  {event.type !== 'vote' && ticketTypes.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ borderRadius: 11, minHeight: 38 }}
                      onClick={() => navigate(`/e/${event.slug}/billets`)}
                    >
                      <Icon name="ticket" size={15} />
                      <span>Acheter un billet</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ borderRadius: 11, minHeight: 38 }}
                    onClick={() => setShareTarget({ title: event.title, url: `/e/${event.slug}` })}
                  >
                    <Icon name="share" size={15} />
                    <span>Partager</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="vl-event-stat-grid">
              {!isTicketOnly ? (
                <>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Votes totaux</div>
                    <div className="vl-event-stat-val tabular-nums">
                      {event.total_votes !== null ? `${formatNumber(event.total_votes)} voix` : 'Masqué'}
                    </div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Candidats</div>
                    <div className="vl-event-stat-val tabular-nums">{candidates.length}</div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Prix de la voix</div>
                    <div className="vl-event-stat-val tabular-nums">{priceDisplay}</div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Fin du vote</div>
                    <div className="vl-event-stat-val tabular-nums">{formatEndDateTime(event.ends_at)}</div>
                  </div>
                </>
              ) : (
                <>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Lieu</div>
                    <div className="vl-event-stat-val">{event.city}, {countryName(event.country)}</div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Catégories</div>
                    <div className="vl-event-stat-val tabular-nums">{ticketTypes.length} passe{ticketTypes.length > 1 ? 's' : ''}</div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Format</div>
                    <div className="vl-event-stat-val">Billets QR</div>
                  </div>
                  <div className="vl-event-stat-box">
                    <div className="vl-event-stat-label">Clôture</div>
                    <div className="vl-event-stat-val tabular-nums">{formatEndDateTime(event.ends_at)}</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Live Dark Countdown Strip */}
          {settings.show_countdown && event.status !== 'ended' && !countdown.expired && (
            <div className="vl-countdown-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="live-dot" />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.86)' }}>
                  {isTicketOnly ? 'Clôture des ventes dans' : 'Fin du vote dans'}
                </span>
              </div>

              <div className="vl-countdown-boxes tabular-nums">
                <div className="vl-countdown-unit">
                  <div className="vl-countdown-num">{countdown.days}</div>
                  <div className="vl-countdown-lbl">JOURS</div>
                </div>
                <div className="vl-countdown-unit">
                  <div className="vl-countdown-num">{countdown.hours}</div>
                  <div className="vl-countdown-lbl">HEURES</div>
                </div>
                <div className="vl-countdown-unit">
                  <div className="vl-countdown-num">{countdown.mins}</div>
                  <div className="vl-countdown-lbl">MIN</div>
                </div>
                <div className="vl-countdown-unit">
                  <div className="vl-countdown-num">{countdown.secs}</div>
                  <div className="vl-countdown-lbl">SEC</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Tabs */}
      <section className="section section-mist" style={{ paddingTop: 28 }}>
        <div className="container">
          {settings.show_participation_gauge && event.total_votes !== null && event.type !== 'ticket' && (
            <div className="vl-card" style={{ padding: '14px 18px', marginBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: '0.84rem' }}>
                <span style={{ fontWeight: 700 }}>Jauge de participation</span>
                <span className="tabular-nums text-soft">
                  {formatNumber(event.total_votes)} / {formatNumber(settings.vote_target_goal)} ({gaugePct}%)
                </span>
              </div>
              <div className="progress-track" style={{ height: 6 }}>
                <div className="progress-fill" style={{ width: `${gaugePct}%` }} />
              </div>
            </div>
          )}

          {settings.results_timing === 'after_close' && event.status !== 'ended' && (
            <div
              className="vl-card"
              style={{
                padding: '12px 16px',
                marginBottom: 18,
                backgroundColor: 'var(--paper)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: '0.88rem',
                fontWeight: 600,
              }}
            >
              <Icon name="lock" size={18} />
              <span>Les compteurs et le classement sont masqués jusqu’à la clôture des votes.</span>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="vl-tabs" role="tablist" style={{ marginBottom: 22 }}>
            {event.type !== 'ticket' && (
              <button
                type="button"
                role="tab"
                className={`vl-tab ${tab === 'candidates' ? 'is-active' : ''}`}
                style={{ minHeight: 40, padding: '8px 16px', fontSize: '0.88rem' }}
                onClick={() => setTab('candidates')}
              >
                Candidats ({candidates.length})
              </button>
            )}
            {categories.length > 0 && (
              <button
                type="button"
                role="tab"
                className={`vl-tab ${tab === 'categories' ? 'is-active' : ''}`}
                style={{ minHeight: 40, padding: '8px 16px', fontSize: '0.88rem' }}
                onClick={() => setTab('categories')}
              >
                Catégories ({categories.length})
              </button>
            )}
            <button
              type="button"
              role="tab"
              className={`vl-tab ${tab === 'about' ? 'is-active' : ''}`}
              style={{ minHeight: 40, padding: '8px 16px', fontSize: '0.88rem' }}
              onClick={() => setTab('about')}
            >
              À propos
            </button>
            {event.type !== 'vote' && (
              <button
                type="button"
                role="tab"
                className={`vl-tab ${tab === 'tickets' ? 'is-active' : ''}`}
                style={{ minHeight: 40, padding: '8px 16px', fontSize: '0.88rem' }}
                onClick={() => setTab('tickets')}
              >
                Billets ({ticketTypes.length})
              </button>
            )}
            {settings.show_sponsors && sponsors.length > 0 && (
              <button
                type="button"
                role="tab"
                className={`vl-tab ${tab === 'sponsors' ? 'is-active' : ''}`}
                style={{ minHeight: 40, padding: '8px 16px', fontSize: '0.88rem' }}
                onClick={() => setTab('sponsors')}
              >
                Sponsors ({sponsors.length})
              </button>
            )}
          </div>

          {tab === 'candidates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="filter-pills">
                  <button
                    type="button"
                    className={`filter-pill ${catFilter === 'all' ? 'is-active' : ''}`}
                    style={{ minHeight: 38, padding: '6px 14px', fontSize: '0.84rem' }}
                    onClick={() => setCatFilter('all')}
                  >
                    Toutes
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`filter-pill ${catFilter === cat.id ? 'is-active' : ''}`}
                      style={{ minHeight: 38, padding: '6px 14px', fontSize: '0.84rem' }}
                      onClick={() => setCatFilter(cat.id)}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div style={{ minWidth: 220, flex: '0 1 280px' }}>
                  <input
                    type="search"
                    className="vl-input"
                    style={{ minHeight: 42, padding: '8px 14px' }}
                    placeholder="Rechercher un candidat..."
                    value={candSearch}
                    onChange={(e) => setCandSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="candidates-grid">
                {filteredCandidates.map((c) => {
                  const catName = categories.find((cat) => cat.id === c.category_id)?.name || '';
                  const isCopied = copiedCandidateId === c.id;
                  return (
                    <article key={c.id} className="vl-cand-card">
                      <div>
                        <div
                          className="vl-cand-card-media"
                          onClick={() => navigate(`/e/${event.slug}/c/${c.slug}`)}
                        >
                          <CandidateAvatar photo={c.photo} name={c.name} size={180} borderRadius="0" />
                          <div className="vl-vote-card-overlays">
                            <span className="vl-card-status-chip tabular-nums">N°{c.number}</span>
                            {c.rank !== null && (
                              <span className={`vl-card-price-chip tabular-nums ${c.rank === 1 ? 'is-blue' : ''}`}>
                                #{c.rank}
                              </span>
                            )}
                          </div>
                        </div>

                        <div style={{ padding: '14px 16px 10px' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)', fontWeight: 600, marginBottom: 3 }}>
                            {catName || 'Candidat officiel'}
                          </div>
                          <h3
                            style={{ cursor: 'pointer', fontSize: '1.06rem', fontWeight: 800, lineHeight: 1.25 }}
                            onClick={() => navigate(`/e/${event.slug}/c/${c.slug}`)}
                          >
                            {c.name}
                          </h3>

                          {(c.votes !== null || c.percentage !== null) && (
                            <div style={{ marginTop: 10 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 5 }}>
                                {c.votes !== null && (
                                  <strong className="tabular-nums">{formatNumber(c.votes)} votes</strong>
                                )}
                                {c.percentage !== null && (
                                  <span className="tabular-nums" style={{ color: 'var(--accent)', fontWeight: 700 }}>{c.percentage}%</span>
                                )}
                              </div>
                              {c.percentage !== null && (
                                <div className="progress-track" style={{ height: 5 }}>
                                  <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(3, c.percentage))}%` }} />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ padding: '8px 16px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {event.status === 'live' ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%', minHeight: 40, borderRadius: 11, fontSize: '0.88rem' }}
                            onClick={() => setVotingCandidate(c)}
                          >
                            Voter
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%', minHeight: 40, borderRadius: 11, fontSize: '0.88rem' }}
                            onClick={() => navigate(`/e/${event.slug}/c/${c.slug}`)}
                          >
                            Voir la fiche
                          </button>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: settings.allow_candidate_share ? '1fr 1fr' : '1fr', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ minHeight: 36, borderRadius: 10, padding: '6px 10px', fontSize: '0.8rem' }}
                            onClick={() => navigate(`/e/${event.slug}/c/${c.slug}`)}
                          >
                            Détails
                          </button>
                          {settings.allow_candidate_share && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ minHeight: 36, borderRadius: 10, padding: '6px 10px', fontSize: '0.8rem' }}
                              onClick={() => handleCopyCandidateLink(c.id, c.slug)}
                            >
                              <Icon name={isCopied ? 'check' : 'copy'} size={13} />
                              <span>{isCopied ? 'Copié' : 'Copier le lien'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Leaderboard & Live Feed */}
              {(leaderboard.length > 0 || (settings.show_live_feed && liveFeed.length > 0)) && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                    gap: 24,
                    marginTop: 12,
                  }}
                >
                  {leaderboard.length > 0 && (
                    <div className="vl-card" style={{ padding: 24 }}>
                      <h3 style={{ marginBottom: 16 }}>
                        {settings.ranking_mode === 'top3' ? 'Top 3 en direct' : 'Classement en direct'}
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {leaderboard.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              borderRadius: 14,
                              backgroundColor: 'var(--mist)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <span className="pill-badge pill-ink tabular-nums">#{item.rank}</span>
                              <span style={{ fontWeight: 700 }}>{item.name}</span>
                            </div>
                            <div className="tabular-nums" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                              {item.votes !== null ? `${formatNumber(item.votes)} votes` : item.percentage !== null ? `${item.percentage}%` : '—'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {settings.show_live_feed && liveFeed.length > 0 && (
                    <div className="vl-card" style={{ padding: 24 }}>
                      <h3 style={{ marginBottom: 16 }}>Derniers votes vérifiés</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {liveFeed.map((f) => (
                          <div
                            key={f.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '10px 0',
                              borderBottom: '1px solid var(--line)',
                              fontSize: '0.9rem',
                            }}
                          >
                            <span>
                              <strong>+{f.quantity}</strong> {f.quantity > 1 ? 'votes' : 'vote'} pour{' '}
                              <strong>{f.candidate_name}</strong>
                            </span>
                            <span className="text-soft" style={{ fontSize: '0.8rem' }}>
                              {f.source === 'free' ? 'Gratuit' : countryName(f.country)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'categories' && (
            <div className="events-grid">
              {categories.map((cat) => (
                <div key={cat.id} className="vl-card" style={{ padding: 24 }}>
                  <h3 style={{ marginBottom: 8 }}>{cat.name}</h3>
                  <p className="text-soft" style={{ marginBottom: 16, fontSize: '0.92rem' }}>
                    {cat.description || 'Catégorie officielle du concours.'}
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setCatFilter(cat.id);
                      setTab('candidates');
                    }}
                  >
                    Voir les nominés
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'about' && (
            <div className="vl-card" style={{ padding: 28, maxWidth: 760 }}>
              <h3 style={{ marginBottom: 12 }}>À propos de l’événement</h3>
              <p className="text-soft" style={{ lineHeight: 1.75 }}>{event.description}</p>
              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)', fontSize: '0.92rem' }}>
                <div>
                  <strong>Organisateur :</strong>{' '}
                  {event.organization_id ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/organisateur/${event.organization_slug || event.organization_id}`)}
                      style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {event.organization_name}
                    </button>
                  ) : (
                    event.organization_name
                  )}
                </div>
                <div style={{ marginTop: 6 }}>
                  <strong>Lieu :</strong>{' '}
                  {[event.venue, event.address, event.city, countryName(event.country)].filter(Boolean).join(', ')}
                </div>
                <div style={{ marginTop: 6 }}>
                  <strong>Période :</strong> Du {formatDateShort(event.starts_at)} au {formatDateShort(event.ends_at)}
                </div>
              </div>
              {event.rules_text && (
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                  <h4 style={{ marginBottom: 8 }}>Règlement officiel</h4>
                  <p className="text-soft" style={{ lineHeight: 1.7, whiteSpace: 'pre-line', fontSize: '0.92rem' }}>
                    {event.rules_text}
                  </p>
                </div>
              )}
            </div>
          )}

          {tab === 'tickets' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {ticketTypes.length === 0 ? (
                <div className="vl-card" style={{ padding: 32, textAlign: 'center' }}>
                  <h3>Aucun billet disponible pour le moment</h3>
                  <p className="text-soft" style={{ marginTop: 8 }}>
                    La billetterie sera affichée dès que l’organisateur publiera des billets.
                  </p>
                </div>
              ) : (
                <div className="events-grid">
                  {ticketTypes.map((tt) => (
                    <div key={tt.id} className="vl-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <h3>{tt.name}</h3>
                          <span className="pill-badge pill-neutral tabular-nums">{tt.remaining} restants</span>
                        </div>
                        <p className="text-soft" style={{ fontSize: '0.92rem' }}>{tt.description}</p>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                        <strong className="tabular-nums" style={{ fontSize: '1.25rem' }}>
                          {formatMoney(tt.price, event.currency)}
                        </strong>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => navigate(`/e/${event.slug}/billets`)}
                        >
                          Réserver
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'sponsors' && (
            <div className="events-grid">
              {sponsors.map((sp) => {
                const partnerLink = sp.link && /^https?:\/\//i.test(sp.link) ? sp.link : '';
                return (
                <div key={sp.id} className="vl-card" style={{ padding: 24, display: 'flex', alignItems: 'center', gap: 16 }}>
                  {partnerLink ? (
                    <a href={partnerLink} target="_blank" rel="noopener noreferrer" aria-label={`Visiter le site de ${sp.name}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                      <span className="partner-logo-circle" style={{ width: 76, height: 76, padding: 10 }}>{sp.logo_text}</span>
                    </a>
                  ) : (
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      backgroundColor: 'var(--ink)',
                      color: 'var(--paper)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: '1.2rem',
                    }}
                  >
                    {sp.logo_text}
                  </div>
                  )}
                  <div>
                    <h4 style={{ fontSize: '1.05rem' }}>{sp.name}</h4>
                    <div className="text-soft" style={{ fontSize: '0.85rem' }}>{sp.tier}</div>
                    {partnerLink && <div className="text-soft" style={{ fontSize: '0.76rem', marginTop: 4 }}>{partnerLink}</div>}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Poster Foreground Lightbox Modal */}
      {posterOpen && (
        <div
          className="center-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Affiche de ${event.title}`}
          onClick={() => setPosterOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: 780,
              width: '100%',
              backgroundColor: 'var(--ink)',
              borderRadius: 22,
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.16)',
              boxShadow: '0 28px 70px rgba(0,0,0,0.48)',
            }}
          >
            <button
              type="button"
              aria-label="Fermer l'affiche"
              onClick={() => setPosterOpen(false)}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                zIndex: 2,
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.2)',
                backgroundColor: 'rgba(10,12,16,0.78)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Icon name="close" size={18} />
            </button>
            <img
              src={event.cover_image}
              alt={event.title}
              referrerPolicy="no-referrer"
              style={{
                width: '100%',
                maxHeight: '84vh',
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>
        </div>
      )}

      {votingCandidate && (
        <VoteDrawer
          event={event}
          candidate={votingCandidate}
          votePacks={votePacks}
          voteMinAmount={config.voteMinAmount}
          allowDailyFreeVote={settings.allow_daily_free_vote}
          onClose={() => setVotingCandidate(null)}
          onSuccess={() => load()}
          onShare={() => {
            const c = votingCandidate;
            setVotingCandidate(null);
            setShareTarget({
              title: c.name,
              url: `/e/${event.slug}/c/${c.slug}`,
              candidateInfo: {
                name: c.name,
                number: c.number,
                category: categories.find((cat) => cat.id === c.category_id)?.name || '',
                eventTitle: event.title,
                photo: c.photo,
              },
            });
          }}
        />
      )}

      {shareTarget && (
        <ShareModal
          title={shareTarget.title}
          url={shareTarget.url}
          candidateInfo={shareTarget.candidateInfo}
          siteName={config.siteName}
          onClose={() => setShareTarget(null)}
        />
      )}
    </div>
  );
};

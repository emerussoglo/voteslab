import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { countryName, formatCountdown, formatDateShort, formatMoney, formatNumber, statusLabel } from '../../../lib/format';
import {
  CandidateFormModal,
  TicketEventFormPage,
  TicketTypeModal,
  VoteFormPage,
  type CandidateModalData,
  type TicketTypeModalData,
} from './DashboardEditors';
import { Icon } from '../../../components/Icons';
import type { AppConfig } from '../../../components/PublicLayout';
import { ShareModal } from '../../../components/ShareModal';
import { CandidateAvatar } from '../../../components/UiHelpers';
import { EventCollaboratorsPanel } from './EventCollaboratorsPanel';
import { downloadPdfReport } from '@/lib/pdf-export';

interface ManageEventPayload {
  accessRole: 'owner' | 'gestionnaire';
  commissionRates: { vote: number; ticket: number; donation: number };
  event: {
    id: string;
    slug: string;
    title: string;
    description: string;
    rules_text?: string;
    category_tag: string;
    visibility?: 'public' | 'unlisted';
    vote_mode?: 'free' | 'paid' | 'mixed';
    type: 'vote' | 'ticket' | 'both';
    status: string;
    rejection_reason?: string | null;
    currency: string;
    vote_price: number;
    starts_at: string;
    ends_at: string;
    cover_image: string;
    logo_image?: string;
    venue?: string;
    address?: string;
    city: string;
    country: string;
    badge_enabled?: number;
    stage_mode: string;
    current_stage: string;
    jury_weight_pct: number;
  };
  settings: {
    show_vote_counts: number;
    show_percentages: number;
    ranking_mode: 'full' | 'top3' | 'none';
    results_timing: 'live' | 'after_close';
    show_total_votes: number;
    show_voter_count: number;
    show_countdown: number;
    show_candidate_media: number;
    show_sponsors: number;
    show_live_feed: number;
    show_participation_gauge: number;
    allow_candidate_share: number;
    show_vote_price: number;
    enable_final_results_page: number;
    allow_daily_free_vote: number;
    max_votes_per_person: number;
    vote_target_goal: number;
  };
  categories: { id: string; name: string }[];
  candidates: {
    id: string;
    category_id: string;
    number: string;
    name: string;
    bio: string;
    photo: string;
    nominee_code: string;
    slug: string;
    votes_sum: number;
    paid_votes: number;
    free_votes: number;
    cancelled_votes: number;
    active: number;
  }[];
  votes: {
    id: string;
    candidate_id: string;
    candidate_name: string;
    quantity: number;
    source: string;
    country: string;
    payer_phone?: string;
    order_amount?: number;
    payment_method?: string;
    flagged: number;
    cancelled: number;
    created_at: string;
  }[];
  orders: {
    id: string;
    type: string;
    amount: number;
    currency: string;
    status: string;
    phone: string;
    email: string;
    buyer_name: string;
    payment_method: string;
    aggregator_ref: string;
    platform_commission?: number;
    payment_fee?: number;
    organizer_net?: number;
    created_at: string;
  }[];
  ticketTypes: {
    id: string;
    name: string;
    description: string;
    price: number;
    stock: number;
    sold_count: number;
    sales_start: string;
    sales_end: string;
    max_per_order?: number;
  }[];
  tickets: {
    id: string;
    code: string;
    buyer_name: string;
    buyer_phone: string;
    ticket_type_id: string;
    ticket_type_name: string;
    status: string;
    used_at: string | null;
    created_at?: string;
  }[];
  promos: { id: string; code: string; discount_pct: number; max_uses: number; used_count: number }[];
  sponsors: { id: string; name: string; tier: string; link?: string | null; logo_text?: string }[];
  visits: { visitor_hash: string; source: string; country: string; device: string; created_at: string }[];
}

const voteModeBadge = (mode?: string) => {
  if (mode === 'free') return 'Vote Gratuit';
  if (mode === 'mixed') return 'Vote Mixte';
  return 'Vote Payant';
};

const statusPillClass = (st: string) => {
  if (st === 'live') return 'pill-ok';
  if (st === 'ended' || st === 'cancelled') return 'pill-warn';
  return 'pill-neutral';
};

const methodLabel = (m: string) => {
  const map: Record<string, string> = {
    wave: 'Wave',
    orange_money: 'Orange Money',
    mtn_momo: 'MTN MoMo',
    moov_money: 'Moov Money',
    card: 'Carte bancaire',
  };
  return map[m] || m || '—';
};

export const EventManagerPanel: React.FC<{
  eventId: string;
  config: AppConfig;
  initialSubTab?: string;
  onBack: () => void;
  navigate: (path: string) => void;
}> = ({ eventId, config, initialSubTab, onBack, navigate }) => {
  const [data, setData] = useState<ManageEventPayload | null>(null);
  const [editingPage, setEditingPage] = useState(false);

  // Vote modals & views
  const [candModal, setCandModal] = useState<{ open: boolean; initial?: CandidateModalData | null }>({ open: false });
  const [ticketModal, setTicketModal] = useState<{ open: boolean; initial?: TicketTypeModalData | null }>({ open: false });
  const [shareOpen, setShareOpen] = useState(false);
  const [ceremonyWall, setCeremonyWall] = useState(false);
  const [showAdvancedVisibility, setShowAdvancedVisibility] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Billetterie subtab ('sales' | 'details' | 'team')
  const [ticketTab, setTicketTab] = useState<'sales' | 'details' | 'team'>('details');
  const [teamOpen, setTeamOpen] = useState(false);
  const didInitTabRef = useRef(false);

  // Filters
  const [voteCandFilter, setVoteCandFilter] = useState('all');
  const [voteStatusFilter, setVoteStatusFilter] = useState<'all' | 'valid' | 'cancelled'>('all');
  const [votePhoneQuery, setVotePhoneQuery] = useState('');
  const [audienceRange, setAudienceRange] = useState<'7d' | '30d' | '90d' | '12m'>('30d');

  // Ticketing participant filters
  const [partQuery, setPartQuery] = useState('');
  const [partTypeFilter, setPartTypeFilter] = useState('all');
  const [partStatusFilter, setPartStatusFilter] = useState<'all' | 'valid' | 'used'>('all');

  // Promo & Sponsor
  const [promoCode, setPromoCode] = useState('');
  const [promoPct, setPromoPct] = useState(15);
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorLink, setSponsorLink] = useState('');
  const [sponsorTier, setSponsorTier] = useState('Partenaire Officiel');

  // Feedback banners
  const [toastMsg, setToastMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const showToast = (msg: string) => {
    setActionErr('');
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const load = useCallback(() => {
    apiFetch<ManageEventPayload>(`/api/dashboard/events/${eventId}/manage`)
      .then((res) => {
        setData(res);
        if (!didInitTabRef.current) {
          didInitTabRef.current = true;
          if (initialSubTab === 'sales' || initialSubTab === 'details' || initialSubTab === 'team') {
            setTicketTab(initialSubTab);
          } else if (res.event.type === 'ticket') {
            setTicketTab(res.ticketTypes.length === 0 || res.event.status === 'draft' ? 'details' : 'sales');
          }
        }
      })
      .catch((err) => setActionErr((err as Error).message));

  }, [eventId, initialSubTab]);

  useEffect(() => {
    didInitTabRef.current = false;
    setData(null);
    load();
  }, [load]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') load();
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const filteredVisits = useMemo(() => {
    const visits = data?.visits || [];
    const days = audienceRange === '7d' ? 7 : audienceRange === '30d' ? 30 : audienceRange === '90d' ? 90 : 365;
    const cutoff = Date.now() - days * 86400_000;
    return visits.filter((v) => new Date(v.created_at).getTime() >= cutoff);
  }, [data?.visits, audienceRange]);

  const audienceStats = useMemo(() => {
    const total = filteredVisits.length;
    const unique = new Set(filteredVisits.map((v) => v.visitor_hash)).size;
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const today = filteredVisits.filter((v) => String(v.created_at).startsWith(todayPrefix)).length;

    const countGroup = (getter: (v: (typeof filteredVisits)[number]) => string) => {
      const m = new Map<string, number>();
      for (const v of filteredVisits) {
        const k = getter(v) || 'Autre';
        m.set(k, (m.get(k) || 0) + 1);
      }
      return Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
    };

    return {
      total,
      unique,
      today,
      sources: countGroup((v) => v.source),
      countries: countGroup((v) => countryName(v.country)),
      devices: countGroup((v) => v.device),
    };
  }, [filteredVisits]);

  if (!data) {
    return (
      <div className="dash-card" role={actionErr ? 'alert' : 'status'} aria-live="polite" style={{ padding: 36, textAlign: 'center', minHeight: 220 }}>
        <h3>{actionErr ? 'Gestion indisponible' : 'Chargement de l’événement…'}</h3>
        <p className="text-soft" style={{ marginTop: 8 }}>
          {actionErr || 'Récupération des données de gestion.'}
        </p>
        {actionErr && (
          <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 14 }} onClick={load}>
            Réessayer
          </button>
        )}
      </div>
    );
  }

  const { event, settings, categories, candidates, votes, orders, ticketTypes, tickets, promos, sponsors } = data;
  const commissionRates = data.commissionRates || { vote: 12, ticket: 8, donation: 8 };
  const commissionRateLabel = event.type === 'both'
    ? `${commissionRates.ticket} % billets / ${commissionRates.vote} % votes`
    : `${event.type === 'ticket' ? commissionRates.ticket : commissionRates.vote} %`;
  const isTicketOnly = event.type === 'ticket';
  const publicUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}${isTicketOnly ? `/e/${event.slug}/billets` : `/e/${event.slug}`}`;

  // Handle inline full-page Edit
  if (editingPage) {
    if (isTicketOnly) {
      return (
        <TicketEventFormPage
          mode="edit"
          config={config}
          initial={{
            id: event.id,
            title: event.title,
            description: event.description,
            category_tag: event.category_tag,
            visibility: event.visibility || 'public',
            starts_at: event.starts_at,
            ends_at: event.ends_at,
            cover_image: event.cover_image,
            logo_image: event.logo_image,
            venue: event.venue,
            address: event.address,
            city: event.city,
            country: event.country,
            currency: event.currency,
            badgeEnabled: Boolean(event.badge_enabled),
          }}
          onCancel={() => setEditingPage(false)}
          onSaved={() => {
            setEditingPage(false);
            load();
            showToast('Événement mis à jour.');
          }}
        />
      );
    }
    return (
      <VoteFormPage
        mode="edit"
        config={config}
        initial={{
          id: event.id,
          title: event.title,
          rules_text: event.rules_text || event.description,
          starts_at: event.starts_at,
          ends_at: event.ends_at,
          vote_mode: event.vote_mode || 'paid',
          vote_price: event.vote_price,
          country: event.country,
          currency: event.currency,
          cover_image: event.cover_image,
          logo_image: event.logo_image,
          hideRanking: settings.results_timing === 'after_close' || settings.ranking_mode === 'none',
        }}
        onCancel={() => setEditingPage(false)}
        onSaved={() => {
          setEditingPage(false);
          load();
          showToast('Vote mis à jour.');
        }}
      />
    );
  }

  const copyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast(publicUrl);
    }
  };

  const handlePublish = async () => {
    setActionErr('');
    try {
      await apiFetch(`/api/dashboard/events/${event.id}/publish`, { method: 'POST' });
      load();
      showToast('Événement soumis à la validation de l’administration.');
    } catch (err) {
      setActionErr((err as Error).message);
    }
  };

  const handleCloseVote = async () => {
    setActionErr('');
    try {
      await apiFetch(`/api/dashboard/events/${event.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'ended' }),
      });
      load();
      showToast('Le scrutin a été clôturé.');
    } catch (err) {
      setActionErr((err as Error).message);
    }
  };

  const handleDeleteEvent = async () => {
    setActionErr('');
    try {
      await apiFetch(`/api/dashboard/events/${event.id}`, { method: 'DELETE' });
      onBack();
    } catch (err) {
      setActionErr((err as Error).message);
      setConfirmDelete(false);
    }
  };

  const saveSettings = async (next: ManageEventPayload['settings']) => {
    setData({ ...data, settings: next });
    await apiFetch(`/api/dashboard/events/${event.id}/settings`, {
      method: 'PUT',
      body: JSON.stringify({
        ...next,
        show_vote_counts: Boolean(next.show_vote_counts),
        show_percentages: Boolean(next.show_percentages),
        show_total_votes: Boolean(next.show_total_votes),
        show_voter_count: Boolean(next.show_voter_count),
        show_countdown: Boolean(next.show_countdown),
        show_candidate_media: Boolean(next.show_candidate_media),
        show_sponsors: Boolean(next.show_sponsors),
        show_live_feed: Boolean(next.show_live_feed),
        show_participation_gauge: Boolean(next.show_participation_gauge),
        allow_candidate_share: Boolean(next.allow_candidate_share),
        show_vote_price: Boolean(next.show_vote_price),
        enable_final_results_page: Boolean(next.enable_final_results_page),
        allow_daily_free_vote: Boolean(next.allow_daily_free_vote),
      }),
    });
    showToast('Paramètres publics enregistrés.');
  };

  const hideRankingOn = settings.results_timing === 'after_close' || settings.ranking_mode === 'none';

  const toggleHideRanking = () => {
    const nextHide = !hideRankingOn;
    saveSettings({
      ...settings,
      results_timing: nextHide ? 'after_close' : 'live',
      ranking_mode: nextHide ? 'none' : 'full',
      show_vote_counts: nextHide ? 0 : 1,
      show_percentages: nextHide ? 0 : 1,
    });
  };

  const exportPdf = (
    filename: string,
    title: string,
    columns: string[],
    rows: (string | number)[][],
    summary?: { label: string; value: string }[],
  ) => {
    downloadPdfReport({ filename, title, columns, rows, summary });
  };

  // Computed metrics
  const paidOrders = orders.filter((o) => o.status === 'paid');
  const failedOrdersCount = orders.filter((o) => o.status === 'failed').length;
  const grossRevenue = paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
  const commissionAmount = paidOrders.reduce((sum, order) => {
    const rate = order.type === 'ticket'
      ? commissionRates.ticket
      : order.type === 'donation'
        ? commissionRates.donation
        : commissionRates.vote;
    const afterPaymentFee = Math.max(0, Number(order.amount || 0) - Number(order.payment_fee || 0));
    return sum + Math.round((afterPaymentFee * rate) / 100);
  }, 0);
  const netRevenue = paidOrders.reduce((sum, order) => {
    const rate = order.type === 'ticket'
      ? commissionRates.ticket
      : order.type === 'donation'
        ? commissionRates.donation
        : commissionRates.vote;
    const afterPaymentFee = Math.max(0, Number(order.amount || 0) - Number(order.payment_fee || 0));
    return sum + Math.max(
      0,
      afterPaymentFee - Math.round((afterPaymentFee * rate) / 100),
    );
  }, 0);

  const conversionPct =
    audienceStats.unique > 0
      ? Math.min(100, Math.round((paidOrders.length / audienceStats.unique) * 1000) / 10)
      : 0;

  /* =========================================================================
     VIEW 1 : BILLETTERIE DETAIL (MATCHING SCREENSHOTS 163419 / 163444 / 163504)
     ========================================================================= */
  if (isTicketOnly) {
    const totalStock = ticketTypes.reduce((s, t) => s + Number(t.stock || 0), 0);
    const totalSold = ticketTypes.reduce((s, t) => s + Number(t.sold_count || 0), 0);
    const remainingPlaces = Math.max(0, totalStock - totalSold);
    const scannedCount = tickets.filter((t) => t.status === 'used').length;

    const filteredTickets = tickets.filter((t) => {
      if (partTypeFilter !== 'all' && t.ticket_type_id !== partTypeFilter) return false;
      if (partStatusFilter !== 'all' && t.status !== partStatusFilter) return false;
      if (partQuery.trim()) {
        const q = partQuery.toLowerCase();
        return `${t.buyer_name} ${t.buyer_phone} ${t.code}`.toLowerCase().includes(q);
      }
      return true;
    });

    const canPublishTicket = ticketTypes.length >= 1;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Header */}
        <div>
          <button type="button" className="dash-back-link" onClick={onBack}>
            ← Mes événements
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14, marginTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              <img
                src={event.cover_image}
                alt={event.title}
                style={{ width: 58, height: 58, borderRadius: 14, objectFit: 'cover', flexShrink: 0, border: '1px solid #EAEAEA' }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: '0.78rem', color: '#6B7280' }}>
                  <span>Billetterie</span>
                  <span className={`pill-badge ${statusPillClass(event.status)}`} style={{ fontSize: '0.7rem', padding: '2px 9px' }}>
                    {statusLabel(event.status)}
                  </span>
                  <span>· {formatDateShort(event.starts_at)}</span>
                  {event.city && <span>· {event.city}</span>}
                </div>
                <h1 style={{ marginTop: 3 }}>{event.title}</h1>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {event.status !== 'pending' && event.status !== 'live' && (
                <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setEditingPage(true)}>
                  <Icon name="edit" size={14} /> Modifier
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={copyPublicLink}>
                <Icon name="copy" size={14} /> {copiedLink ? 'Lien copié !' : 'Copier le lien'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setShareOpen(true)}>
                <Icon name="share" size={14} /> Partager
              </button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => navigate(`/e/${event.slug}/billets`)}>
                <Icon name="arrowUpRight" size={14} /> Voir la page
              </button>
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="dash-subtabs" role="tablist">
          {[
            { id: 'sales' as const, label: 'Ventes et participants' },
            { id: 'details' as const, label: 'Détails et billets' },
            { id: 'team' as const, label: `Équipe & Scan (${scannedCount}/${tickets.length})` },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              role="tab"
              className={`dash-subtab ${ticketTab === st.id ? 'is-active' : ''}`}
              onClick={() => setTicketTab(st.id)}
            >
              {st.label}
            </button>
          ))}
        </div>

        {actionErr && (
          <div style={{ padding: '10px 14px', borderRadius: 12, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.83rem', fontWeight: 600 }}>
            {actionErr}
          </div>
        )}
        {toastMsg && (
          <div className="pill-badge pill-ok" style={{ padding: '8px 16px', alignSelf: 'flex-start' }}>
            {toastMsg}
          </div>
        )}

        {/* TAB: DÉTAILS ET BILLETS */}
        {ticketTab === 'details' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Publication Checklist Card */}
            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <h3>Publication</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {data.accessRole === 'owner' && event.status !== 'pending' && (confirmDelete ? (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(false)}>
                        Annuler
                      </button>
                      <button type="button" className="btn btn-sm" style={{ backgroundColor: 'var(--danger)', color: '#FFFFFF' }} onClick={handleDeleteEvent}>
                        Confirmer la suppression
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setConfirmDelete(true)}>
                      <Icon name="trash" size={14} /> Supprimer
                    </button>
                  ))}

                  {event.status === 'pending' ? (
                    <span className="pill-badge pill-warn">En attente de validation</span>
                  ) : event.status === 'live' ? (
                    <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={handleCloseVote}>
                      Fermer les ventes
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!canPublishTicket}
                      onClick={handlePublish}
                      title={!canPublishTicket ? 'Ajoutez au moins un type de billet' : 'Publier en ligne'}
                    >
                      <Icon name="rocket" size={14} /> Soumettre pour validation
                    </button>
                  )}
                </div>
              </div>
              {event.rejection_reason && (
                <p role="alert" style={{ color: '#B42318', fontSize: '0.84rem' }}>
                  Motif du refus : {event.rejection_reason}
                </p>
              )}

              <div className="dash-checklist">
                <div className="dash-check-chip is-ready">
                  <Icon name="check" size={15} />
                  <span>Informations de l&apos;événement</span>
                </div>
                <div className={`dash-check-chip ${canPublishTicket ? 'is-ready' : ''}`}>
                  <Icon name={canPublishTicket ? 'check' : 'clock'} size={15} />
                  <span>Au moins un type de billet ({ticketTypes.length})</span>
                </div>
              </div>
            </div>

            {/* Types de billets Card */}
            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <h3>Types de billets</h3>
                <button type="button" className="btn btn-dark btn-sm" disabled={event.status === 'pending'} onClick={() => setTicketModal({ open: true, initial: null })}>
                  <Icon name="plus" size={14} /> Ajouter un billet
                </button>
              </div>

              {ticketTypes.length === 0 ? (
                <div
                  style={{
                    border: '1.5px dashed #D5D8E0',
                    borderRadius: 16,
                    padding: '38px 20px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <span className="dash-upload-icon" style={{ backgroundColor: '#F4F5F7', color: '#4B5563' }}>
                    <Icon name="ticket" size={18} />
                  </span>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>Aucun type de billet</div>
                  <p className="text-soft" style={{ fontSize: '0.82rem', maxWidth: 420, lineHeight: 1.5 }}>
                    Ajoutez par exemple « Early bird », « Standard » et « VIP ». Un prix de 0 crée un billet gratuit ; un billet payant coûte au moins 100 FCFA.
                  </p>
                  <button type="button" className="btn btn-dark btn-sm" disabled={event.status === 'pending'} onClick={() => setTicketModal({ open: true, initial: null })}>
                    <Icon name="plus" size={14} /> Ajouter un billet
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {ticketTypes.map((tt) => {
                    const pct = tt.stock > 0 ? Math.min(100, Math.round((tt.sold_count / tt.stock) * 100)) : 0;
                    return (
                      <div
                        key={tt.id}
                        style={{
                          border: '1px solid #EAEAEA',
                          borderRadius: 16,
                          padding: '14px 16px',
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div style={{ minWidth: 200, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.94rem' }}>{tt.name}</strong>
                            <span className="pill-badge pill-accent tabular-nums" style={{ fontSize: '0.72rem', padding: '2px 9px' }}>
                              {tt.price === 0 ? 'Gratuit' : formatMoney(tt.price, event.currency)}
                            </span>
                          </div>
                          {tt.description && (
                            <p className="text-soft" style={{ fontSize: '0.79rem', marginTop: 3 }}>{tt.description}</p>
                          )}
                          <div style={{ marginTop: 8, maxWidth: 260 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#6B7280', marginBottom: 4 }}>
                              <span>Vendus</span>
                              <strong className="tabular-nums">{tt.sold_count} / {tt.stock}</strong>
                            </div>
                            <div className="progress-track" style={{ height: 5 }}>
                              <div className="progress-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ backgroundColor: '#FFFFFF' }}
                            disabled={event.status === 'pending'}
                            onClick={() => setTicketModal({ open: true, initial: tt })}
                          >
                            <Icon name="edit" size={14} /> Modifier
                          </button>
                          {tt.sold_count === 0 && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ backgroundColor: '#FFFFFF', color: 'var(--danger)' }}
                              disabled={event.status === 'pending'}
                              onClick={async () => {
                                await apiFetch(`/api/dashboard/ticket-types/${tt.id}`, { method: 'DELETE' });
                                load();
                              }}
                              aria-label={`Supprimer ${tt.name}`}
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3>Partenaires de l’événement</h3>
              <form
                onSubmit={async (eventSubmit) => {
                  eventSubmit.preventDefault();
                  setActionErr('');
                  try {
                    await apiFetch(`/api/dashboard/events/${event.id}/sponsors`, {
                      method: 'POST',
                      body: JSON.stringify({ name: sponsorName, link: sponsorLink, tier: sponsorTier }),
                    });
                    setSponsorName('');
                    setSponsorLink('');
                    showToast('Partenaire ajouté.');
                    load();
                  } catch (sponsorError) {
                    setActionErr((sponsorError as Error).message);
                  }
                }}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}
              >
                <input className="vl-input" required maxLength={80} placeholder="Nom du partenaire" value={sponsorName} onChange={(eventInput) => setSponsorName(eventInput.target.value)} />
                <input className="vl-input" maxLength={200} type="url" placeholder="Site web (facultatif)" value={sponsorLink} onChange={(eventInput) => setSponsorLink(eventInput.target.value)} />
                <input className="vl-input" maxLength={60} placeholder="Type de partenariat" value={sponsorTier} onChange={(eventInput) => setSponsorTier(eventInput.target.value)} />
                <button type="submit" className="btn btn-dark btn-sm">Ajouter le partenaire</button>
              </form>
              {sponsors.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {sponsors.map((sponsor) => (
                    <div key={sponsor.id} className="pill-badge pill-neutral">
                      {sponsor.name}{sponsor.link ? ` · ${sponsor.link}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Codes Promo Card */}
            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3>Codes promo billetterie</h3>
              {event.status !== 'pending' && <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch(`/api/dashboard/events/${event.id}/promos`, {
                    method: 'POST',
                    body: JSON.stringify({ code: promoCode, discountPct: promoPct, maxUses: 100 }),
                  });
                  setPromoCode('');
                  load();
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <input className="vl-input" style={{ flex: '1 1 180px' }} required placeholder="CODE20" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
                <input type="number" className="vl-input tabular-nums" style={{ width: 96 }} min={1} max={90} value={promoPct} onChange={(e) => setPromoPct(Number(e.target.value))} />
                <button type="submit" className="btn btn-dark btn-sm">Créer</button>
              </form>}
              {promos.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {promos.map((p) => (
                    <span key={p.id} className="pill-badge pill-neutral tabular-nums">
                      {p.code} (-{p.discount_pct}%) · {p.used_count}/{p.max_uses}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: VENTES ET PARTICIPANTS */}
        {ticketTab === 'sales' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 4 KPI Cards */}
            <div className="dash-kpi-grid">
              <div className="dash-kpi-card">
                <div className="dash-kpi-label">Montant encaissé</div>
                <div className="dash-kpi-value tabular-nums">{formatMoney(grossRevenue, event.currency)}</div>
              </div>
              <div className="dash-kpi-card">
                <div className="dash-kpi-label">Commission VotesLab ({commissionRates.ticket} %)</div>
                <div className="dash-kpi-value tabular-nums">{formatMoney(commissionAmount, event.currency)}</div>
              </div>
              <div className="dash-kpi-card">
                <div className="dash-kpi-label">Votre revenu net</div>
                <div className="dash-kpi-value tabular-nums">{formatMoney(netRevenue, event.currency)}</div>
              </div>
              <div className="dash-kpi-card">
                <div className="dash-kpi-label">Places restantes</div>
                <div className="dash-kpi-value tabular-nums">{formatNumber(remainingPlaces)}</div>
                <div className="dash-kpi-sub">Entrées : {scannedCount} / {tickets.length} · sur {formatNumber(totalStock)}</div>
              </div>
              <p className="text-soft" style={{ gridColumn: '1 / -1', fontSize: '0.77rem', margin: 0 }}>
                La commission est prélevée au moment du retrait.
              </p>
            </div>

            {/* Participants Card */}
            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <h3>Participants ({filteredTickets.length})</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ backgroundColor: '#FFFFFF' }}
                  onClick={() =>
                    exportPdf(
                      `participants-${event.slug}.pdf`,
                      `Liste des acheteurs et billets — ${event.title}`,
                      ['Code billet', 'Acheteur', 'Téléphone', 'Billet', 'Statut'],
                      filteredTickets.map((t) => [t.code, t.buyer_name, t.buyer_phone, t.ticket_type_name, statusLabel(t.status)]),
                      [{ label: 'Billets dans la liste', value: formatNumber(filteredTickets.length) }],
                    )
                  }
                >
                  <Icon name="download" size={14} /> Export PDF
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <input
                  className="vl-input"
                  style={{ flex: '1 1 200px' }}
                  placeholder="Nom, e-mail, téléphone ou code billet"
                  value={partQuery}
                  onChange={(e) => setPartQuery(e.target.value)}
                />
                <select className="vl-select" style={{ width: 170 }} value={partTypeFilter} onChange={(e) => setPartTypeFilter(e.target.value)}>
                  <option value="all">Tous les billets</option>
                  {ticketTypes.map((tt) => (
                    <option key={tt.id} value={tt.id}>{tt.name}</option>
                  ))}
                </select>
                <div className="dash-filter-bar">
                  {[
                    { id: 'all' as const, label: 'Tous' },
                    { id: 'valid' as const, label: 'Valides' },
                    { id: 'used' as const, label: 'Scannés' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={`dash-filter-pill ${partStatusFilter === st.id ? 'is-active' : ''}`}
                      onClick={() => setPartStatusFilter(st.id)}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTickets.length === 0 ? (
                <div style={{ padding: '26px 12px', textAlign: 'center', color: '#6B7280', fontSize: '0.83rem' }}>
                  {tickets.length === 0 ? 'Aucun participant pour le moment.' : 'Aucun résultat pour ces filtres.'}
                </div>
              ) : (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Participant</th>
                        <th>Catégorie</th>
                        <th>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTickets.map((t) => (
                        <tr key={t.id}>
                          <td className="tabular-nums" style={{ fontWeight: 700 }}>{t.code}</td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{t.buyer_name}</div>
                            <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>{t.buyer_phone}</div>
                          </td>
                          <td>{t.ticket_type_name}</td>
                          <td>
                            <span className={`pill-badge ${t.status === 'valid' ? 'pill-ok' : 'pill-warn'}`}>
                              {statusLabel(t.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Par type de billet + Équipe d'accueil */}
            <div className="dash-quick-grid">
              <div className="dash-card">
                <h3 style={{ marginBottom: 10 }}>Par type de billet</h3>
                {ticketTypes.length === 0 ? (
                  <p className="text-soft" style={{ fontSize: '0.82rem' }}>Aucun billet configuré.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {ticketTypes.map((tt) => (
                      <div key={tt.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.83rem', paddingBottom: 8, borderBottom: '1px solid #F1F2F4' }}>
                        <strong>{tt.name}</strong>
                        <span className="tabular-nums text-soft">{tt.sold_count} / {tt.stock} vendus</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="dash-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3>Équipe d&apos;accueil</h3>
                  <button type="button" className="btn btn-dark btn-sm" onClick={() => setTicketTab('team')}>
                    <Icon name="plus" size={14} /> Inviter un membre
                  </button>
                </div>
                <p className="text-soft" style={{ fontSize: '0.82rem' }}>
                  Gérez les rôles et les accès de l&apos;équipe de cet événement.
                </p>
              </div>
            </div>

            {/* Paiements */}
            <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3>Paiements</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ backgroundColor: '#FFFFFF' }}
                  onClick={() =>
                    exportPdf(
                      `paiements-${event.slug}.pdf`,
                      `Relevé financier — ${event.title}`,
                      ['Date', 'Référence', 'Client', 'Montant'],
                      orders.map((o) => [formatDateShort(o.created_at), o.aggregator_ref || o.id, o.buyer_name, formatMoney(o.amount, o.currency)]),
                      [
                        { label: 'Montant encaissé', value: formatMoney(grossRevenue, event.currency) },
                        { label: `Commission VotesLab (${commissionRates.ticket} %)`, value: formatMoney(commissionAmount, event.currency) },
                        { label: 'Votre revenu net', value: formatMoney(netRevenue, event.currency) },
                      ],
                    )
                  }
                >
                  <Icon name="download" size={14} /> Export PDF
                </button>
              </div>

              {orders.length === 0 ? (
                <div style={{ padding: '20px 10px', textAlign: 'center', color: '#6B7280', fontSize: '0.83rem' }}>
                  Aucun paiement pour cet événement.
                </div>
              ) : (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th>Réf.</th>
                        <th>Client</th>
                        <th>Réseau</th>
                        <th>Montant</th>
                        <th>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="tabular-nums">{o.aggregator_ref || o.id}</td>
                          <td>{o.buyer_name} · {o.phone}</td>
                          <td>{methodLabel(o.payment_method)}</td>
                          <td className="tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(o.amount, o.currency)}</td>
                          <td>
                            <span className={`pill-badge ${o.status === 'paid' ? 'pill-ok' : o.status === 'failed' ? 'pill-danger' : 'pill-warn'}`}>
                              {statusLabel(o.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Audience de la page */}
            <AudienceBlock
              title="Audience de la page"
              range={audienceRange}
              onRangeChange={setAudienceRange}
              stats={audienceStats}
              conversionPct={conversionPct}
            />
          </div>
        )}

        {/* TAB: ÉQUIPE & SCANNER QR */}
        {ticketTab === 'team' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="dash-card">
              <h3>Scanner les billets</h3>
              <p className="text-soft" style={{ margin: '6px 0 12px' }}>
                Le scanner dédié permet le contrôle par caméra ou la saisie manuelle, avec un résultat plein écran.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/dashboard/scanner')}>
                <Icon name="camera" size={15} /> Ouvrir le scanner
              </button>
            </div>
            {data.accessRole === 'owner'
              ? <EventCollaboratorsPanel eventId={event.id} />
              : <div className="dash-card text-soft">Seul le propriétaire peut gérer l’équipe. Vous pouvez contrôler les billets depuis le scanner.</div>}
          </div>
        )}

        {ticketModal.open && (
          <TicketTypeModal
            eventId={event.id}
            currency={event.currency}
            initial={ticketModal.initial}
            onClose={() => setTicketModal({ open: false })}
            onSaved={load}
          />
        )}

        {shareOpen && (
          <ShareModal
            title={event.title}
            subtitle="Lien direct de votre billetterie"
            url={`/e/${event.slug}/billets`}
            siteName={config.siteName}
            onClose={() => setShareOpen(false)}
          />
        )}
      </div>
    );
  }

  /* =========================================================================
     VIEW 2 : VOTE DETAIL (MATCHING SCREENSHOTS 161909 / 162010 / 162151 / 162220)
     ========================================================================= */
  const totalVotes = candidates.reduce((s, c) => s + Number(c.votes_sum || 0), 0);
  const totalPaidVotes = candidates.reduce((s, c) => s + Number(c.paid_votes || 0), 0);
  const rankedCandidates = [...candidates].sort((a, b) => Number(b.votes_sum) - Number(a.votes_sum));
  const flaggedVotes = votes.filter((v) => v.flagged && !v.cancelled);

  const filteredVotes = votes.filter((v) => {
    if (voteCandFilter !== 'all' && v.candidate_id !== voteCandFilter) return false;
    if (voteStatusFilter === 'valid' && v.cancelled) return false;
    if (voteStatusFilter === 'cancelled' && !v.cancelled) return false;
    if (votePhoneQuery.trim()) {
      const q = votePhoneQuery.toLowerCase();
      return `${v.payer_phone || ''} ${v.candidate_name}`.toLowerCase().includes(q);
    }
    return true;
  });

  const visibilityToggles: { key: keyof ManageEventPayload['settings']; label: string }[] = [
    { key: 'show_vote_counts', label: 'Afficher les compteurs de votes' },
    { key: 'show_percentages', label: 'Afficher les pourcentages' },
    { key: 'show_total_votes', label: 'Afficher le total des votes' },
    { key: 'show_voter_count', label: 'Afficher le nombre de votants' },
    { key: 'show_countdown', label: 'Afficher le compte à rebours' },
    { key: 'show_candidate_media', label: 'Afficher les photos des candidats' },
    { key: 'show_live_feed', label: 'Afficher le flux des derniers votes' },
    { key: 'show_participation_gauge', label: 'Afficher la jauge de participation' },
    { key: 'allow_candidate_share', label: 'Autoriser le partage & carte PNG' },
    { key: 'show_vote_price', label: 'Afficher le prix unitaire du vote' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header matching screenshot 161909 */}
      <div>
        <button type="button" className="dash-back-link" onClick={onBack}>
          ← Votes
        </button>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, marginTop: 4 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', minWidth: 0 }}>
            <img
              src={event.cover_image}
              alt={event.title}
              style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover', flexShrink: 0, border: '1px solid #EAEAEA' }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: '0.78rem', color: '#6B7280' }}>
                <span style={{ fontWeight: 600 }}>{voteModeBadge(event.vote_mode)}</span>
                <span className={`pill-badge ${statusPillClass(event.status)}`} style={{ fontSize: '0.7rem', padding: '2px 9px' }}>
                  {statusLabel(event.status)}
                </span>
                <span>· {formatDateShort(event.starts_at)} → {formatDateShort(event.ends_at)}</span>
                {event.vote_mode !== 'free' && (
                  <span>· <strong className="tabular-nums">{formatMoney(event.vote_price, event.currency)}</strong> / vote</span>
                )}
              </div>
              <h1 style={{ marginTop: 4 }}>{event.title}</h1>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', color: '#374151' }}>
              <span>Masquer le classement avant la clôture</span>
              <button
                type="button"
                role="switch"
                aria-checked={hideRankingOn}
                className={`switch-toggle ${hideRankingOn ? 'is-on' : ''}`}
                disabled={event.status === 'pending'}
                onClick={toggleHideRanking}
              >
                <span className="switch-thumb" />
              </button>
            </label>

            {event.status !== 'pending' && (
            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={() => setCandModal({ open: true, initial: null })}
            >
              <Icon name="plus" size={14} /> Candidat
            </button>
            )}
          </div>
        </div>

        {/* Action Buttons Strip */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
          <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setTeamOpen((open) => !open)}>
            Équipe
          </button>
          {event.status === 'pending' ? (
            <span className="pill-badge pill-warn">En attente de validation</span>
          ) : event.status !== 'live' && event.status !== 'ended' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handlePublish}>
              <Icon name="rocket" size={14} /> Soumettre pour validation
            </button>
          )}
          {event.rejection_reason && (
            <span role="alert" style={{ color: '#B42318', fontSize: '0.82rem', alignSelf: 'center' }}>
              Motif du refus : {event.rejection_reason}
            </span>
          )}
          {event.status !== 'pending' && event.status !== 'live' && (
            <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setEditingPage(true)}>
              <Icon name="edit" size={14} /> Modifier
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={copyPublicLink}>
            <Icon name="copy" size={14} /> {copiedLink ? 'Lien copié !' : 'Copier le lien'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setShareOpen(true)}>
            <Icon name="share" size={14} /> Partager
          </button>
          <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => navigate(`/e/${event.slug}`)}>
            <Icon name="arrowUpRight" size={14} /> Voir la page
          </button>
          <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setCeremonyWall(true)}>
            Mur cérémonie
          </button>
          {event.status !== 'pending' && (
            <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setShowAdvancedVisibility((v) => !v)}>
              <Icon name="settings" size={14} /> Visibilité
            </button>
          )}
          {event.status === 'live' && (
            <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={handleCloseVote}>
              Clôturer
            </button>
          )}
          {data.accessRole === 'owner' && event.status !== 'pending' && paidOrders.length === 0 && (
            confirmDelete ? (
              <button type="button" className="btn btn-sm" style={{ backgroundColor: 'var(--danger)', color: '#FFFFFF' }} onClick={handleDeleteEvent}>
                Confirmer suppression
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF', color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={14} /> Supprimer
              </button>
            )
          )}
        </div>
      </div>

      {teamOpen && (data.accessRole === 'owner'
        ? <EventCollaboratorsPanel eventId={event.id} />
        : <div className="dash-card text-soft">Seul le propriétaire peut gérer l’équipe de cet événement.</div>)}

      {/* Warning banner when < 2 candidates */}
      {candidates.length < 2 && (
        <div className="dash-notice-info">
          <Icon name="alert" size={17} />
          <span>Ajoutez au moins deux candidats pour pouvoir publier le vote.</span>
        </div>
      )}

      {actionErr && (
        <div style={{ padding: '10px 14px', borderRadius: 12, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.83rem', fontWeight: 600 }}>
          {actionErr}
        </div>
      )}
      {toastMsg && (
        <div className="pill-badge pill-ok" style={{ padding: '8px 16px', alignSelf: 'flex-start' }}>
          {toastMsg}
        </div>
      )}

      {/* Optional Advanced Visibility Settings Panel */}
      {showAdvancedVisibility && (
        <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Visibilité publique détaillée</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAdvancedVisibility(false)}>Fermer</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
            {visibilityToggles.map((t) => {
              const on = Boolean(settings[t.key]);
              return (
                <div key={t.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 12, backgroundColor: '#F6F6F4' }}>
                  <span style={{ fontSize: '0.81rem', fontWeight: 600 }}>{t.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    className={`switch-toggle ${on ? 'is-on' : ''}`}
                    onClick={() => saveSettings({ ...settings, [t.key]: on ? 0 : 1 })}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Key event metrics */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Votes totaux</div>
          <div className="dash-kpi-value tabular-nums">{formatNumber(totalVotes)}</div>
        </div>
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Votes payants</div>
          <div className="dash-kpi-value tabular-nums">{formatNumber(totalPaidVotes)}</div>
        </div>
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Montant encaissé</div>
          <div className="dash-kpi-value tabular-nums">{formatMoney(grossRevenue, event.currency)}</div>
        </div>
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Commission VotesLab ({commissionRateLabel})</div>
          <div className="dash-kpi-value tabular-nums">{formatMoney(commissionAmount, event.currency)}</div>
        </div>
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Votre revenu net</div>
          <div className="dash-kpi-value tabular-nums">{formatMoney(netRevenue, event.currency)}</div>
          <div className="dash-kpi-sub">La commission est prélevée au moment du retrait.</div>
        </div>
        <div className="dash-kpi-card">
          <div className="dash-kpi-label">Clôture dans</div>
          <div className="dash-kpi-value tabular-nums" style={{ fontSize: '1.18rem' }}>
            {event.status === 'ended' ? 'Clôturé' : formatCountdown(event.ends_at)}
          </div>
        </div>
      </div>

      {/* Classement en direct + Alertes anti-fraude / Revenus nets */}
      <div className="dash-two-col">
        <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h3>Classement en direct</h3>
            {hideRankingOn && (
              <span className="pill-badge pill-warn" style={{ fontSize: '0.7rem' }}>Masqué côté public</span>
            )}
          </div>
          {rankedCandidates.length === 0 ? (
            <div style={{ padding: '24px 10px', textAlign: 'center', color: '#6B7280', fontSize: '0.83rem' }}>
              Aucun candidat pour le moment.
            </div>
          ) : (
            <div className="dash-table-wrap" style={{ border: 'none', overflowX: 'auto' }}>
              <table className="dash-table" style={{ display: 'table', minWidth: 420 }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Candidat</th>
                    <th>Payants</th>
                    <th>Annulés</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedCandidates.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="tabular-nums" style={{ fontWeight: 700 }}>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{c.name}</div>
                        <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>N°{c.number}</div>
                      </td>
                      <td className="tabular-nums">{formatNumber(c.paid_votes || 0)}</td>
                      <td className="tabular-nums">{formatNumber(c.cancelled_votes || 0)}</td>
                      <td className="tabular-nums" style={{ fontWeight: 800 }}>{formatNumber(c.votes_sum)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="dash-card">
            <h3 style={{ marginBottom: 8 }}>Alertes anti-fraude</h3>
            {flaggedVotes.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: '#6B7280' }}>Aucune alerte.</div>
            ) : (
              <div style={{ fontSize: '0.82rem', color: 'var(--warn)', fontWeight: 600 }}>
                {flaggedVotes.length} pic(s) de vote à vérifier dans l&apos;historique.
              </div>
            )}
          </div>

          <div className="dash-kpi-card is-accent" style={{ padding: 20 }}>
            <div className="dash-kpi-label">Revenus nets du vote</div>
            <div className="dash-kpi-value tabular-nums" style={{ fontSize: 'clamp(1.3rem, 5vw, 1.65rem)', marginTop: 8 }}>
              {formatMoney(netRevenue, event.currency)}
            </div>
            <div className="dash-kpi-sub" style={{ marginTop: 6 }}>
              Brut {formatMoney(grossRevenue, event.currency)} · Commission prélevée au retrait ({commissionRateLabel})
            </div>
          </div>
        </div>
      </div>

      {/* Candidats (N) Section */}
      <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3>Candidats ({candidates.length})</h3>
          {event.status !== 'pending' && <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" style={{ backgroundColor: '#FFFFFF' }} onClick={() => setShowCsvImport((v) => !v)}>
              Import CSV
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={() => setCandModal({ open: true, initial: null })}>
              <Icon name="plus" size={14} /> Ajouter un candidat
            </button>
          </div>}
        </div>

        {showCsvImport && (
          <div style={{ padding: 14, borderRadius: 14, backgroundColor: '#F6F6F4', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="vl-label">Import rapide CSV (numéro, nom, présentation, téléphone)</label>
            <textarea
              className="vl-textarea"
              rows={3}
              placeholder="03, Moussa Traoré, Artiste acoustique, +2250700112233"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCsvImport(false)}>Annuler</button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={async () => {
                  if (!csvText.trim()) return;
                  await apiFetch(`/api/dashboard/events/${event.id}/candidates/import`, {
                    method: 'POST',
                    body: JSON.stringify({ csvText, categoryId: categories[0]?.id || 'default' }),
                  });
                  setCsvText('');
                  setShowCsvImport(false);
                  load();
                  showToast('Candidats importés.');
                }}
              >
                Importer
              </button>
            </div>
          </div>
        )}

        {candidates.length === 0 ? (
          <div
            style={{
              border: '1.5px dashed #D5D8E0',
              borderRadius: 16,
              padding: '34px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Aucun candidat</div>
            <p className="text-soft" style={{ fontSize: '0.82rem', maxWidth: 380 }}>
              Ajoutez au moins deux candidats pour pouvoir publier le vote.
            </p>
            {event.status !== 'pending' && <button type="button" className="btn btn-dark btn-sm" onClick={() => setCandModal({ open: true, initial: null })}>
              <Icon name="plus" size={14} /> Ajouter un candidat
            </button>}
          </div>
        ) : (
          <div className="dash-candidates-grid">
            {candidates.map((c) => (
              <div key={c.id} className="dash-cand-card">
                <div>
                  <div style={{ height: 158, backgroundColor: '#0A0C10', position: 'relative' }}>
                    <CandidateAvatar photo={c.photo} name={c.name} size={158} borderRadius="0" />
                    <span
                      className="pill-badge"
                      style={{ position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(10,12,16,0.78)', color: '#FFFFFF', fontSize: '0.72rem', padding: '3px 9px' }}
                    >
                      N°{c.number}
                    </span>
                  </div>
                  <div style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{c.name}</div>
                    {c.bio && (
                      <p className="text-soft" style={{ fontSize: '0.76rem', marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {c.bio}
                      </p>
                    )}
                    <div style={{ marginTop: 8, fontSize: '0.8rem', fontWeight: 700, color: '#8A4CF3' }} className="tabular-nums">
                      {formatNumber(c.votes_sum)} votes
                    </div>
                  </div>
                </div>

                {event.status !== 'pending' && <div style={{ padding: '10px 14px', borderTop: '1px solid #F1F2F4', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1, backgroundColor: '#FFFFFF' }}
                    onClick={() => setCandModal({ open: true, initial: c })}
                  >
                    <Icon name="edit" size={13} /> Modifier
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ backgroundColor: '#FFFFFF', color: 'var(--danger)' }}
                    aria-label={`Supprimer ${c.name}`}
                    onClick={async () => {
                      await apiFetch(`/api/dashboard/candidates/${c.id}`, { method: 'DELETE' });
                      load();
                    }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historique des votes */}
      <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3>Historique des votes</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ backgroundColor: '#FFFFFF' }}
            onClick={() =>
              exportPdf(
                `votes-${event.slug}.pdf`,
                `Historique des votes — ${event.title}`,
                ['Candidat', 'Votes', 'Source', 'Date', 'Statut'],
                filteredVotes.map((v) => [v.candidate_name, v.quantity, v.source, formatDateShort(v.created_at), v.cancelled ? 'Annulé' : 'Valide']),
                [
                  { label: 'Votes valides', value: formatNumber(candidates.reduce((sum, candidate) => sum + Number(candidate.votes_sum || 0), 0)) },
                  { label: 'Montant encaissé', value: formatMoney(grossRevenue, event.currency) },
                  { label: `Commission VotesLab (${commissionRateLabel})`, value: formatMoney(commissionAmount, event.currency) },
                  { label: 'Votre revenu net', value: formatMoney(netRevenue, event.currency) },
                ],
              )
            }
          >
            <Icon name="download" size={14} /> Export PDF
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <select className="vl-select" style={{ width: 190 }} value={voteCandFilter} onChange={(e) => setVoteCandFilter(e.target.value)}>
            <option value="all">Tous les candidats</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>N°{c.number} · {c.name}</option>
            ))}
          </select>

          <div className="dash-filter-bar">
            {[
              { id: 'all' as const, label: 'Tous' },
              { id: 'valid' as const, label: 'Valides' },
              { id: 'cancelled' as const, label: 'Annulés' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                className={`dash-filter-pill ${voteStatusFilter === s.id ? 'is-active' : ''}`}
                onClick={() => setVoteStatusFilter(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <input
            className="vl-input"
            style={{ flex: '1 1 200px' }}
            placeholder="Rechercher par numéro payeur"
            value={votePhoneQuery}
            onChange={(e) => setVotePhoneQuery(e.target.value)}
          />
        </div>

        {filteredVotes.length === 0 ? (
          <div style={{ padding: '24px 10px', textAlign: 'center', color: '#6B7280', fontSize: '0.83rem' }}>
            Aucun vote pour ce filtre.
          </div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Candidat</th>
                  <th>Quantité</th>
                  <th>Source</th>
                  <th>Date</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredVotes.slice(0, 30).map((v) => (
                  <tr key={v.id}>
                    <td style={{ fontWeight: 700 }}>{v.candidate_name}</td>
                    <td className="tabular-nums">+{formatNumber(v.quantity)}</td>
                    <td>{v.source === 'free' ? 'Gratuit' : methodLabel(v.payment_method || 'mobile_money')}</td>
                    <td style={{ fontSize: '0.78rem', color: '#6B7280' }}>{formatDateShort(v.created_at)}</td>
                    <td>
                      {v.cancelled ? (
                        <span className="pill-badge pill-danger">Annulé</span>
                      ) : v.flagged ? (
                        <span className="pill-badge pill-warn">Suspect</span>
                      ) : (
                        <span className="pill-badge pill-ok">Valide</span>
                      )}
                    </td>
                    <td>
                      {!v.cancelled && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await apiFetch(`/api/dashboard/votes/${v.id}/cancel`, {
                              method: 'POST',
                              body: JSON.stringify({ reason: 'Anomalie signalée par l’organisateur' }),
                            });
                            load();
                          }}
                        >
                          Annuler
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paiements des votes */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>Paiements des votes</h3>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ backgroundColor: '#FFFFFF' }}
            onClick={() =>
              exportPdf(
                `paiements-votes-${event.slug}.pdf`,
                `Relevé financier des votes — ${event.title}`,
                ['Date', 'Référence', 'Client', 'Montant'],
                orders.map((o) => [formatDateShort(o.created_at), o.aggregator_ref || o.id, o.buyer_name, formatMoney(o.amount, o.currency)]),
                [
                  { label: 'Montant encaissé', value: formatMoney(grossRevenue, event.currency) },
                  { label: `Commission VotesLab (${commissionRates.vote} %)`, value: formatMoney(commissionAmount, event.currency) },
                  { label: 'Votre revenu net', value: formatMoney(netRevenue, event.currency) },
                ],
              )
            }
          >
            <Icon name="download" size={14} /> Export PDF
          </button>
        </div>

        <div className="dash-sales-kpis">
          <div className="dash-kpi-card">
            <div className="dash-kpi-label">Montant encaissé</div>
            <div className="dash-kpi-value tabular-nums">{formatMoney(grossRevenue, event.currency)}</div>
          </div>
          <div className="dash-kpi-card">
            <div className="dash-kpi-label">Commission VotesLab ({commissionRateLabel})</div>
            <div className="dash-kpi-value tabular-nums">{formatMoney(commissionAmount, event.currency)}</div>
          </div>
          <div className="dash-kpi-card">
            <div className="dash-kpi-label">Votre revenu net</div>
            <div className="dash-kpi-value tabular-nums">{formatMoney(netRevenue, event.currency)}</div>
          </div>
          <div className="dash-kpi-card is-dark">
            <div className="dash-kpi-label">Transactions payées</div>
            <div className="dash-kpi-value tabular-nums">{formatNumber(paidOrders.length)}</div>
            <div className="dash-kpi-sub">{formatNumber(failedOrdersCount)} échouée(s)</div>
          </div>
          <p className="text-soft" style={{ gridColumn: '1 / -1', fontSize: '0.77rem', margin: 0 }}>
            La commission est prélevée au moment du retrait.
          </p>
        </div>

        <div className="dash-card">
          {orders.length === 0 ? (
            <div style={{ padding: '16px 8px', textAlign: 'center', color: '#6B7280', fontSize: '0.83rem' }}>
              Aucun paiement pour ce vote.
            </div>
          ) : (
            <div className="dash-table-wrap" style={{ border: 'none', overflowX: 'auto' }}>
              <table className="dash-table" style={{ display: 'table', minWidth: 460 }}>
                <thead>
                  <tr>
                    <th>Référence</th>
                    <th>Votant</th>
                    <th>Réseau</th>
                    <th>Montant</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 25).map((o) => (
                    <tr key={o.id}>
                      <td className="tabular-nums">{o.aggregator_ref || o.id}</td>
                      <td>{o.phone}</td>
                      <td>{methodLabel(o.payment_method)}</td>
                      <td className="tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(o.amount, o.currency)}</td>
                      <td>
                        <span className={`pill-badge ${o.status === 'paid' ? 'pill-ok' : o.status === 'failed' ? 'pill-danger' : 'pill-warn'}`}>
                          {statusLabel(o.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Audience du vote */}
      <AudienceBlock
        title="Audience du vote"
        range={audienceRange}
        onRangeChange={setAudienceRange}
        stats={audienceStats}
        conversionPct={conversionPct}
      />

      {/* Candidate Modal */}
      {candModal.open && (
        <CandidateFormModal
          eventId={event.id}
          categories={categories}
          defaultNumber={String(candidates.length + 1)}
          initial={candModal.initial}
          onClose={() => setCandModal({ open: false })}
          onSaved={load}
        />
      )}

      {/* Share Modal */}
      {shareOpen && (
        <ShareModal
          title={event.title}
          subtitle="Partagez le lien de vote"
          url={`/e/${event.slug}`}
          siteName={config.siteName}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Fullscreen Ceremony Live Results Wall */}
      {ceremonyWall && (
        <div className="ceremony-wall">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="pill-badge pill-accent">Mur de résultats en direct</span>
              <h1 style={{ marginTop: 10 }}>{event.title}</h1>
            </div>
            <button type="button" className="btn btn-secondary-dark" onClick={() => setCeremonyWall(false)}>
              Quitter le plein écran
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {rankedCandidates.map((c, idx) => {
              const max = Math.max(1, ...rankedCandidates.map((x) => Number(x.votes_sum)));
              const pct = Math.round((Number(c.votes_sum) / max) * 100);
              return (
                <div
                  key={c.id}
                  style={{
                    padding: 22,
                    borderRadius: 22,
                    backgroundColor: 'var(--ink-soft)',
                    border: '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <span className="pill-badge pill-accent tabular-nums">#{idx + 1}</span>
                      <h3 style={{ fontSize: '1.6rem' }}>{c.name}</h3>
                    </div>
                    <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                      {formatNumber(c.votes_sum)} votes
                    </div>
                  </div>
                  <div className="progress-track" style={{ backgroundColor: 'rgba(255,255,255,0.12)', height: 12 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ================= SHARED AUDIENCE ANALYTICS BLOCK ================= */
const AudienceBlock: React.FC<{
  title: string;
  range: '7d' | '30d' | '90d' | '12m';
  onRangeChange: (r: '7d' | '30d' | '90d' | '12m') => void;
  stats: {
    total: number;
    unique: number;
    today: number;
    sources: [string, number][];
    countries: [string, number][];
    devices: [string, number][];
  };
  conversionPct: number;
}> = ({ title, range, onRangeChange, stats, conversionPct }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
      <h3>{title}</h3>
      <div className="dash-period-bar">
        {[
          { id: '7d' as const, label: '7 j' },
          { id: '30d' as const, label: '30 j' },
          { id: '90d' as const, label: '90 j' },
          { id: '12m' as const, label: '12 mois' },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            className={`dash-period-pill ${range === p.id ? 'is-active' : ''}`}
            onClick={() => onRangeChange(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>

    <div className="dash-kpi-grid">
      <div className="dash-kpi-card">
        <div className="dash-kpi-label">Visites</div>
        <div className="dash-kpi-value tabular-nums">{formatNumber(stats.total)}</div>
      </div>
      <div className="dash-kpi-card">
        <div className="dash-kpi-label">Visiteurs uniques</div>
        <div className="dash-kpi-value tabular-nums">{formatNumber(stats.unique)}</div>
      </div>
      <div className="dash-kpi-card">
        <div className="dash-kpi-label">Aujourd&apos;hui</div>
        <div className="dash-kpi-value tabular-nums">{formatNumber(stats.today)}</div>
      </div>
      <div className="dash-kpi-card is-accent">
        <div className="dash-kpi-label">Conversion</div>
        <div className="dash-kpi-value tabular-nums">{conversionPct} %</div>
      </div>
    </div>

    <div className="dash-quick-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
      {[
        { label: 'Sources', items: stats.sources },
        { label: 'Pays', items: stats.countries },
        { label: 'Appareils', items: stats.devices },
      ].map((grp) => (
        <div key={grp.label} className="dash-card">
          <h3 style={{ marginBottom: 10 }}>{grp.label}</h3>
          {grp.items.length === 0 ? (
            <div className="text-soft" style={{ fontSize: '0.8rem' }}>Aucune donnée sur la période.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.81rem' }}>
              {grp.items.map(([k, cnt]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-soft">{k}</span>
                  <strong className="tabular-nums">{cnt}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  </div>
);

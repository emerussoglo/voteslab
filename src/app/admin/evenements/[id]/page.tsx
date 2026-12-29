'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../../lib/api';

interface EventReview {
  event: {
    id: string;
    title: string;
    description: string;
    type: string;
    status: string;
    country: string;
    city: string;
    venue: string;
    address: string;
    category_tag: string;
    cover_image: string;
    starts_at: string;
    ends_at: string;
    vote_mode: string;
    vote_price: number;
    currency: string;
    rules_text: string;
    organization_name: string;
    organizer_name: string;
    organizer_email: string;
    rejection_reason: string | null;
  };
  settings: {
    show_vote_counts: number;
    show_percentages: number;
    ranking_mode: string;
  } | null;
  categories: { id: string; name: string; description: string }[];
  candidates: { id: string; name: string; number: string; bio: string; photo: string; category_id: string }[];
  ticketTypes: { id: string; name: string; description: string; price: number; stock: number; sales_start: string; sales_end: string }[];
  donationCampaign: { goal_amount: number | null; suggested_amounts_json: string; allow_custom_amount: number } | null;
}

const dateText = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

const parseSuggestedAmounts = (json: string): number[] => {
  try {
    const parsed: unknown = JSON.parse(json || '[]');
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch (error) {
    console.error('Unable to parse suggested campaign amounts:', error);
    return [];
  }
};

export default function AdminEventReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<EventReview | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await apiFetch<EventReview>(`/api/admin/events/${encodeURIComponent(id)}`));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (decision: 'approve' | 'reject') => {
    setError('');
    if (decision === 'reject' && !reason.trim()) {
      setError('Le motif du refus est obligatoire.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/admin/events/${encodeURIComponent(id)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason: reason.trim() }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <main className="admin-page"><section className="admin-panel admin-empty">Chargement du dossier…</section></main>;
  }
  if (!data) {
    return <main className="admin-page"><div className="admin-alert" role="alert">{error || 'Événement introuvable.'}</div></main>;
  }

  const { event, settings, categories, candidates, ticketTypes, donationCampaign } = data;

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow"><a href="/admin/evenements">Événements</a> · Revue</p>
          <h1>{event.title}</h1>
          <p className="admin-muted">{event.organization_name} · {event.organizer_name} · {event.organizer_email}</p>
        </div>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}

      <section className="admin-panel">
        <h2>Aperçu</h2>
        {event.cover_image && <img className="admin-event-cover" src={event.cover_image} alt={`Couverture de ${event.title}`} />}
        <dl className="admin-details">
          <div><dt>Type</dt>          <dd>{event.type === 'donation' ? 'Campagne de dons / cagnottes' : event.type === 'ticket' ? 'Billetterie' : event.type === 'vote' ? 'Vote' : 'Vote et billetterie'}</dd></div>
          <div><dt>Statut</dt><dd>{event.status}</dd></div>
          <div><dt>Pays / ville</dt><dd>{event.country} · {event.city || '—'}</dd></div>
          <div><dt>Catégorie</dt><dd>{event.category_tag || '—'}</dd></div>
          <div><dt>Début</dt><dd>{dateText(event.starts_at)}</dd></div>
          <div><dt>Fin</dt><dd>{dateText(event.ends_at)}</dd></div>
          <div><dt>Lieu</dt><dd>{[event.venue, event.address].filter(Boolean).join(' · ') || '—'}</dd></div>
          {event.type !== 'ticket' && event.type !== 'donation' && <div><dt>Vote</dt><dd>{event.vote_mode} · {Number(event.vote_price).toLocaleString('fr-FR')} {event.currency}</dd></div>}
        </dl>
        <h3 className="admin-subheading">Description</h3>
        <p>{event.description || event.rules_text || 'Aucune description.'}</p>
        {event.type === 'donation' && donationCampaign && (
          <dl className="admin-details">
            <div><dt>Objectif de collecte</dt><dd>{donationCampaign.goal_amount ? `${Number(donationCampaign.goal_amount).toLocaleString('fr-FR')} ${event.currency}` : 'Aucun objectif défini'}</dd></div>
            <div><dt>Montants suggérés</dt><dd>{parseSuggestedAmounts(donationCampaign.suggested_amounts_json).map((amount) => amount.toLocaleString('fr-FR')).join(' · ') || 'Aucun'}</dd></div>
            <div><dt>Montant libre</dt><dd>{donationCampaign.allow_custom_amount ? 'Autorisé' : 'Désactivé'}</dd></div>
          </dl>
        )}
      </section>

      {event.type !== 'ticket' && event.type !== 'donation' && (
        <section className="admin-panel">
          <h2>Candidats et catégories</h2>
          {categories.map((category) => (
            <div className="admin-review-group" key={category.id}>
              <h3>{category.name}</h3>
              {category.description && <p className="admin-muted">{category.description}</p>}
              {candidates.filter((candidate) => candidate.category_id === category.id).map((candidate) => (
                <article className="admin-review-candidate" key={candidate.id}>
                  {candidate.photo && !candidate.photo.startsWith('svg:') && <img src={candidate.photo} alt="" />}
                  <div><strong>{candidate.number} · {candidate.name}</strong><p>{candidate.bio || 'Aucune biographie.'}</p></div>
                </article>
              ))}
            </div>
          ))}
          <p className="admin-muted">
            Votes visibles : {settings?.show_vote_counts ? 'oui' : 'non'} ·
            Pourcentages : {settings?.show_percentages ? 'oui' : 'non'} ·
            Classement : {settings?.ranking_mode || '—'}
          </p>
        </section>
      )}

      {event.type !== 'vote' && event.type !== 'donation' && (
        <section className="admin-panel">
          <h2>Types de billets</h2>
          {ticketTypes.length ? ticketTypes.map((ticket) => (
            <article className="admin-review-ticket" key={ticket.id}>
              <strong>{ticket.name}</strong>
              <span>{Number(ticket.price).toLocaleString('fr-FR')} {event.currency} · Stock : {ticket.stock}</span>
              <small>Vente : {dateText(ticket.sales_start)} – {dateText(ticket.sales_end)}</small>
              {ticket.description && <p>{ticket.description}</p>}
            </article>
          )) : <p className="admin-muted">Aucun billet configuré.</p>}
        </section>
      )}

      {event.status === 'pending' ? (
        <section className="admin-panel">
          <h2>Décision de validation</h2>
          <label className="admin-field">
            <span>Motif de refus (obligatoire pour refuser)</span>
            <textarea rows={4} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="admin-actions">
            <button type="button" className="admin-button is-danger" disabled={saving} onClick={() => void decide('reject')}>Refuser</button>
            <button type="button" className="admin-button" disabled={saving} onClick={() => void decide('approve')}>Approuver et publier</button>
          </div>
        </section>
      ) : event.rejection_reason ? (
        <section className="admin-panel"><h2>Motif du refus</h2><p>{event.rejection_reason}</p></section>
      ) : null}
    </main>
  );
}

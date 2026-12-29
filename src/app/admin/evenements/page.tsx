'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';

interface AdminEvent {
  id: string;
  title: string;
  organization_name: string;
  type: string;
  status: string;
  starts_at: string;
  ends_at: string;
  rejection_reason: string | null;
  votes: number;
  tickets_sold: number;
}

const statusLabel = (status: string) => ({
  draft: 'Brouillon',
  pending: 'En attente',
  rejected: 'Refusé',
  live: 'Publié',
  upcoming: 'À venir',
  ended: 'Clôturé',
  suspended: 'Suspendu',
}[status] || status);

const dateLabel = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(value));

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [savingId, setSavingId] = useState('');
  const [status, setStatus] = useState('pending');
  const [type, setType] = useState('all');
  const [pendingDonations, setPendingDonations] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    try {
      const [result, pendingCount] = await Promise.all([
        apiFetch<{ events: AdminEvent[] }>(`/api/admin/events?status=${encodeURIComponent(status)}&type=${encodeURIComponent(type)}`),
        apiFetch<{ donationCount: number }>('/api/admin/events/pending-count'),
      ]);
      setEvents(result.events);
      setPendingDonations(pendingCount.donationCount);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [status, type]);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === 'visible') void load();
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

  const toggleSuspension = async (event: AdminEvent) => {
    setSavingId(event.id);
    setError('');
    try {
      await apiFetch(`/api/admin/events/${encodeURIComponent(event.id)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ action: event.status === 'suspended' ? 'reactivate' : 'suspend' }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingId('');
    }
  };

  return (
    <main className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-eyebrow">Administration</p>
          <h1>Événements</h1>
        </div>
        <label className="admin-filter">
          <span className="admin-sr-only">Filtrer les événements</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="pending">En attente de validation</option>
            <option value="all">Tous les événements</option>
            <option value="draft">Brouillons</option>
            <option value="live">Publiés</option>
            <option value="upcoming">À venir</option>
            <option value="ended">Clôturés</option>
            <option value="rejected">Refusés</option>
            <option value="suspended">Suspendus</option>
          </select>
        </label>
        <nav aria-label="Types d’événements" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            { value: 'all', label: 'Tous' },
            { value: 'vote', label: 'Votes' },
            { value: 'ticket', label: 'Billetteries' },
            { value: 'donation', label: `Dons / Cagnottes${pendingDonations ? ` (${pendingDonations})` : ''}` },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              className={`admin-button ${type === item.value ? '' : 'is-secondary'}`}
              onClick={() => setType(item.value)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      <section className="admin-panel">
        <div className="admin-panel-heading"><h2>{events.length} événement(s)</h2></div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Titre</th><th>Organisateur</th><th>Type</th><th>Statut</th><th>Dates</th><th>Votes</th><th>Billets</th><th></th></tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>
                    {event.title}
                    {event.rejection_reason && <small>Motif : {event.rejection_reason}</small>}
                  </td>
                  <td>{event.organization_name}</td>
                  <td>{event.type === 'donation' ? 'Dons / Cagnottes' : event.type === 'ticket' ? 'Billetterie' : event.type === 'vote' ? 'Vote' : 'Vote et billetterie'}</td>
                  <td><span className={`admin-status status-${event.status}`}>{statusLabel(event.status)}</span></td>
                  <td>{dateLabel(event.starts_at)}<small>au {dateLabel(event.ends_at)}</small></td>
                  <td>{Number(event.votes).toLocaleString('fr-FR')}</td>
                  <td>{Number(event.tickets_sold).toLocaleString('fr-FR')}</td>
                  <td>
                    {event.status === 'pending' ? (
                      <a className="admin-row-link" href={`/admin/evenements/${encodeURIComponent(event.id)}`}>Examiner</a>
                    ) : ['live', 'upcoming', 'suspended'].includes(event.status) && (
                      <button
                        type="button"
                        className={`admin-button ${event.status === 'suspended' ? '' : 'is-danger'}`}
                        disabled={savingId === event.id}
                        onClick={() => void toggleSuspension(event)}
                      >
                        {savingId === event.id ? '…' : event.status === 'suspended' ? 'Réactiver' : 'Suspendre'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {loading && <tr><td colSpan={8} className="admin-empty">Chargement…</td></tr>}
              {!loading && events.length === 0 && <tr><td colSpan={8} className="admin-empty">{status === 'pending' ? 'Aucun événement en attente.' : 'Aucun événement.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

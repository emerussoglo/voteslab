import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { EventCard, type EventSummary } from './HomePage';
import { DEMO_HOME_DATA } from '../lib/demoEvents';

const getMatchingDemoEvents = (
  type: string,
  country: string,
  status: string,
  query: string,
  sort: string,
): EventSummary[] =>
  DEMO_HOME_DATA.events
    .filter((event) => {
      if (type === 'vote' && event.type === 'ticket') return false;
      if (type === 'ticket' && event.type === 'vote') return false;
      if (country !== 'all' && event.country !== country) return false;
      if (status !== 'all' && event.status !== status) return false;
      const search = query.trim().toLocaleLowerCase();
      return !search || `${event.title} ${event.city} ${event.category_tag} ${event.organization_name || ''}`.toLocaleLowerCase().includes(search);
    })
    .sort((a, b) => {
      if (sort === 'closing_soon') return a.ends_at.localeCompare(b.ends_at);
      if (sort === 'popular') return (b.total_votes || 0) - (a.total_votes || 0);
      return Number(b.is_featured) - Number(a.is_featured);
    });

export const EventsListPage: React.FC<{
  config: AppConfig;
  initialQuery: URLSearchParams;
  navigate: (path: string) => void;
}> = ({ config, initialQuery, navigate }) => {
  const [events, setEvents] = useState<EventSummary[]>(DEMO_HOME_DATA.events);
  const [type, setType] = useState(initialQuery.get('type') || 'all');
  const [country, setCountry] = useState(initialQuery.get('country') || 'all');
  const [status, setStatus] = useState(initialQuery.get('status') || 'all');
  const [sort, setSort] = useState('recent');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 3;

  useEffect(() => {
    const params = new URLSearchParams();
    if (type !== 'all') params.set('type', type);
    if (country !== 'all') params.set('country', country);
    if (status !== 'all') params.set('status', status);
    if (sort) params.set('sort', sort);
    if (q.trim()) params.set('q', q.trim());

    apiFetch<{ events: EventSummary[] }>(`/api/events?${params.toString()}`)
      .then((res) => {
        setEvents(res.events.length > 0 ? res.events : getMatchingDemoEvents(type, country, status, q, sort));
        setPage(1);
      })
      .catch(() => {
        setEvents(getMatchingDemoEvents(type, country, status, q, sort));
        setPage(1);
      });
  }, [type, country, status, sort, q]);

  const resetFilters = () => {
    setType('all');
    setCountry('all');
    setStatus('all');
    setSort('recent');
    setQ('');
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEvents = events.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="section section-mist" style={{ minHeight: '75vh' }}>
      <div className="container">
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)' }}>Tous les événements</h1>
          <p className="text-soft" style={{ marginTop: 6, fontSize: '0.94rem' }}>
            {events.length} événement{events.length > 1 ? 's' : ''} disponible{events.length > 1 ? 's' : ''}.
          </p>
        </div>

        <div className="vl-card" style={{ padding: 16, marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="filter-pills">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'vote', label: 'e-vote' },
                { id: 'ticket', label: 'e-ticket' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`filter-pill ${type === t.id ? 'is-active' : ''}`}
                  style={{ minHeight: 40, padding: '8px 16px' }}
                  onClick={() => setType(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380, display: 'flex', alignItems: 'center' }}>
              <span style={{ position: 'absolute', left: 14, color: 'var(--text-soft)', display: 'flex', pointerEvents: 'none' }}>
                <Icon name="search" size={18} />
              </span>
              <input
                type="search"
                className="vl-input"
                style={{ paddingLeft: 42, paddingRight: q ? 38 : 16, minHeight: 44 }}
                placeholder="Rechercher par titre, ville..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {q && (
                <button
                  type="button"
                  aria-label="Effacer"
                  onClick={() => setQ('')}
                  style={{ position: 'absolute', right: 10, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-soft)', display: 'flex' }}
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <select aria-label="Pays" className="vl-select" style={{ minHeight: 42 }} value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="all">Tous les pays</option>
              {config.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>

            <select aria-label="Statut" className="vl-select" style={{ minHeight: 42 }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Tous les statuts</option>
              <option value="live">En cours</option>
              <option value="upcoming">À venir</option>
              <option value="ended">Terminé</option>
            </select>

            <select aria-label="Trier" className="vl-select" style={{ minHeight: 42 }} value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="recent">Plus récents</option>
              <option value="closing_soon">Bientôt clôturés</option>
              <option value="popular">Plus populaires</option>
            </select>
          </div>
        </div>

        {events.length === 0 ? (
          <div className="vl-card" style={{ padding: 36, textAlign: 'center' }}>
            <h3>Aucun événement trouvé</h3>
            <p className="text-soft" style={{ marginTop: 8, marginBottom: 18 }}>
              Modifiez votre recherche ou réinitialisez les filtres.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={resetFilters}>
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <>
            <div className="events-grid">
              {pagedEvents.map((ev) => (
                <EventCard
                  key={ev.id}
                  ev={ev}
                  onOpen={(slug) => navigate(`/e/${slug}`)}
                  onOpenOrganizer={(orgId) => navigate(`/organisateur/${orgId}`)}
                />
              ))}
            </div>

            <div className="vl-pagination" aria-label="Pagination">
              <button
                type="button"
                className="vl-page-btn"
                aria-label="Page précédente"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`vl-page-btn ${safePage === num ? 'is-active' : ''}`}
                  onClick={() => setPage(num)}
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                className="vl-page-btn"
                aria-label="Page suivante"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                ›
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

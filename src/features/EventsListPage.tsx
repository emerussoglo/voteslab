import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { EventCard, type EventSummary } from './HomePage';

export const EventsListPage: React.FC<{
  config: AppConfig;
  initialQuery: string;
  initialEvents?: EventSummary[];
  navigate: (path: string) => void;
}> = ({ config, initialQuery, initialEvents = [], navigate }) => {
  const initialQueryParams = new URLSearchParams(initialQuery);
  const [events, setEvents] = useState<EventSummary[]>(initialEvents);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [type, setType] = useState(initialQueryParams.get('type') || 'all');
  const [country, setCountry] = useState(initialQueryParams.get('country') || 'all');
  const [status, setStatus] = useState(initialQueryParams.get('status') || 'all');
  const [sort, setSort] = useState('recent');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 3;
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      if (initialEvents.length > 0 || (type === 'all' && country === 'all' && status === 'all' && sort === 'recent' && !q.trim())) return;
    }
    const params = new URLSearchParams();
    if (type !== 'all') params.set('type', type);
    if (country !== 'all') params.set('country', country);
    if (status !== 'all') params.set('status', status);
    if (sort) params.set('sort', sort);
    if (q.trim()) params.set('q', q.trim());

    let active = true;
    setIsLoading(true);
    setLoadError('');
    apiFetch<{ events: EventSummary[] }>(`/api/events?${params.toString()}`)
      .then((res) => {
        if (active) {
          setEvents(res.events);
          setLoadError('');
          setPage(1);
        }
      })
      .catch(() => {
        if (active) {
          setEvents([]);
          setLoadError('Les événements ne sont pas disponibles pour le moment. Réessayez plus tard.');
          setPage(1);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, country, status, sort, q, loadAttempt, initialEvents.length]);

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
            {isLoading ? 'Chargement des événements…' : `${events.length} événement${events.length > 1 ? 's' : ''} disponible${events.length > 1 ? 's' : ''}.`}
          </p>
        </div>

        <div className="vl-card" style={{ padding: 16, marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="filter-pills">
              {[
                { id: 'all', label: 'Tous' },
                { id: 'vote', label: 'e-vote' },
                { id: 'ticket', label: 'e-ticket' },
                { id: 'donation', label: 'Dons / Cagnottes' },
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

        {isLoading ? (
          <div className="events-grid" role="status" aria-live="polite" aria-label="Chargement des événements">
            {[0, 1, 2].map((item) => <div key={item} className="vl-card" style={{ padding: 20, minHeight: 260, background: 'linear-gradient(90deg,var(--mist),var(--paper),var(--mist))', backgroundSize: '200% 100%' }} />)}
          </div>
        ) : events.length === 0 ? (
          <div className="vl-card" style={{ padding: 36, textAlign: 'center' }}>
            <h3>
              {loadError
                ? 'Événements indisponibles'
                : q || type !== 'all' || country !== 'all' || status !== 'all'
                  ? 'Aucun événement trouvé'
                  : 'Aucun événement pour le moment'}
            </h3>
            <p className="text-soft" style={{ marginTop: 8, marginBottom: 18 }}>
              {loadError ||
                (q || type !== 'all' || country !== 'all' || status !== 'all'
                  ? 'Modifiez votre recherche ou réinitialisez les filtres.'
                  : 'Les événements à venir apparaîtront ici dès leur publication.')}
            </p>
            {loadError && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                Réessayer
              </button>
            )}
            {!loadError && (q || type !== 'all' || country !== 'all' || status !== 'all') && (
              <button type="button" className="btn btn-primary btn-sm" onClick={resetFilters}>
                Réinitialiser les filtres
              </button>
            )}
            {!loadError && !q && type === 'all' && country === 'all' && status === 'all' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/inscription')}>Organiser mon événement</button>
            )}
          </div>
        ) : (
          <>
            <div className="events-grid">
              {pagedEvents.map((ev) => (
                <EventCard
                  key={ev.id}
                  ev={ev}
                  onOpen={(slug) => navigate(ev.type === 'donation' ? `/don/${slug}` : `/e/${slug}`)}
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

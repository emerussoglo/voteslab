import React, { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import { countryName } from '../lib/format';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { ShareModal } from '../components/ShareModal';
import { OrgAvatar, Reveal } from '../components/UiHelpers';
import { PegtopLoader } from '../components/PegtopLoader';
import { EventCard, type EventSummary } from './HomePage';
import { NotFoundPage } from './StaticPages';

interface OrganizerPayload {
  organizer: {
    id: string;
    slug: string;
    name: string;
    logo: string;
    country: string;
    created_at: string;
  };
  events: EventSummary[];
}

export const OrganizerProfilePage: React.FC<{
  organizerId: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ organizerId, config, navigate }) => {
  const [data, setData] = useState<OrganizerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'all' | 'vote' | 'ticket'>('all');
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setNotFound(false);
    setLoading(true);
    apiFetch<OrganizerPayload>(`/api/organizers/${encodeURIComponent(organizerId)}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        document.title = `${res.organizer.name} — ${config.siteName}`;
        if (res.organizer.slug && organizerId !== res.organizer.slug) {
          navigate(`/organisateur/${res.organizer.slug}`);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          return;
        }
        setError((err as Error).message || 'Organisateur introuvable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organizerId, config.siteName, loadAttempt, navigate]);

  if (notFound) {
    return <NotFoundPage navigate={navigate} />;
  }

  if (error) {
    return (
      <section className="section section-paper" style={{ minHeight: '65vh' }}>
        <div className="container" style={{ textAlign: 'center', padding: 48 }}>
          <h2>Organisateur introuvable</h2>
          <p className="text-soft" style={{ marginTop: 8, marginBottom: 24 }}>{error}</p>
          <button type="button" className="btn btn-secondary" style={{ marginRight: 10 }} onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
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
      <section className="section section-paper" style={{ minHeight: '65vh', display: 'grid', placeItems: 'center' }}>
        <PegtopLoader label={loading ? 'Chargement du profil organisateur…' : 'Chargement en cours…'} />
      </section>
    );
  }

  const { organizer, events } = data;
  const voteEvents = events.filter((e) => e.type === 'vote' || e.type === 'both');
  const ticketEvents = events.filter((e) => e.type === 'ticket' || e.type === 'both');

  const visibleEvents =
    tab === 'vote' ? voteEvents : tab === 'ticket' ? ticketEvents : events;

  const bannerImage = events.find((e) => e.cover_image)?.cover_image || '';
  const joinedLabel = organizer.created_at
    ? new Date(organizer.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    : '';

  return (
    <Reveal>
    <section className="section section-paper" style={{ paddingTop: 24, minHeight: '72vh' }}>
      <div className="container">
        <div style={{ marginBottom: 16 }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: 'var(--text-soft)', paddingLeft: 0, minHeight: 34, fontSize: '0.88rem' }}
            onClick={() => navigate('/evenements')}
          >
            <Icon name="arrowLeft" size={16} />
            <span>Retour aux événements</span>
          </button>
        </div>

        <div className="vl-org-banner">
          {bannerImage && (
            <img
              src={bannerImage}
              alt=""
              referrerPolicy="no-referrer"
              style={{ filter: 'blur(2px)', transform: 'scale(1.04)' }}
            />
          )}
        </div>

        <div className="vl-org-identity-row">
          <div className="vl-org-identity-left">
            <div className="vl-org-avatar-lg">
              <OrgAvatar logo={organizer.logo} name={organizer.name} size={88} />
            </div>

            <div style={{ paddingTop: 12 }}>
              <h1 style={{ fontSize: 'clamp(1.45rem, 2.8vw, 2rem)', margin: 0 }}>{organizer.name}</h1>
              <div
                className="text-soft"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px 12px',
                  fontSize: '0.86rem',
                  marginTop: 6,
                }}
              >
                <span className="tabular-nums">
                  {events.length} événement{events.length > 1 ? 's' : ''} publié{events.length > 1 ? 's' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{countryName(organizer.country)}</span>
                {joinedLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Icon name="calendar" size={14} />
                      Sur {config.siteName} depuis {joinedLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: 11, minHeight: 40, padding: '8px 16px' }}
              onClick={() => setShareOpen(true)}
            >
              <Icon name="share" size={15} />
              <span>Partager</span>
            </button>
          </div>
        </div>

        <div className="vl-org-tabs-bar" role="tablist">
          <button
            type="button"
            role="tab"
            className={`vl-org-tab-btn ${tab === 'all' ? 'is-active' : ''}`}
            onClick={() => setTab('all')}
          >
            <span>Tous</span>
            <span className="vl-org-tab-count tabular-nums">{events.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`vl-org-tab-btn ${tab === 'vote' ? 'is-active' : ''}`}
            onClick={() => setTab('vote')}
          >
            <span>Concours</span>
            <span className="vl-org-tab-count tabular-nums">{voteEvents.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`vl-org-tab-btn ${tab === 'ticket' ? 'is-active' : ''}`}
            onClick={() => setTab('ticket')}
          >
            <span>Billetterie</span>
            <span className="vl-org-tab-count tabular-nums">{ticketEvents.length}</span>
          </button>
        </div>

        {visibleEvents.length === 0 ? (
          <div className="vl-card" style={{ padding: 36, textAlign: 'center', maxWidth: 480, margin: '24px auto' }}>
            <h3>Aucun événement dans cette catégorie</h3>
            <p className="text-soft" style={{ marginTop: 6 }}>
              Cet organisateur n&apos;a pas encore publié de projet dans cet onglet.
            </p>
          </div>
        ) : (
          <div className="events-grid">
            {visibleEvents.map((ev) => (
              <EventCard
                key={ev.id}
                ev={ev}
                onOpen={(slug) => navigate(`/e/${slug}`)}
                onOpenOrganizer={(id) => navigate(`/organisateur/${id}`)}
              />
            ))}
          </div>
        )}
      </div>

      {shareOpen && (
        <ShareModal
          title={organizer.name}
          url={`/organisateur/${organizer.slug}`}
          siteName={config.siteName}
          onClose={() => setShareOpen(false)}
        />
      )}
    </section>
    </Reveal>
  );
};

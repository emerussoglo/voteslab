import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { countryName, formatCountdown, formatDateShort, formatMoney, formatNumber, statusLabel, typeLabel } from '../lib/format';
import { Icon } from '../components/Icons';
import { RotatingGlobe } from '../components/RotatingGlobe';
import { AnimatedCounter, BackgroundFloatingIcons, OrgAvatar, Reveal } from '../components/UiHelpers';
import type { AppConfig } from '../components/PublicLayout';

const ARTICLE_IMAGES = [
  '/src/assets/images/about_team_meeting_1796506599133.jpg',
  '/src/assets/images/about_mission_laptop_1796506599683.jpg',
  '/src/assets/images/about_team_tablet_1796506599509.jpg',
]; 

const TESTIMONIALS = [
  {
    id: 't1',
    name: 'Mireille Adébayo',
    role: 'Directrice de gala · Abidjan Awards',
    avatar: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
    quote:
      "Pour notre troisième édition, nous redoutions les pics de trafic en fin de soirée. VotesLab a encaissé plus de 42 000 voix via Wave et Orange Money sans aucun ralentissement, avec un suivi limpide pour nos huissiers.",
  },
  {
    id: 't2',
    name: 'Merwane SAGBO',
    role: 'Promoteur culturel · Cotonou Live',
    avatar: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
    quote:
      "Ce qui a tout changé pour notre équipe, c'est la transparence des frais et le contrôle d'accès par QR code le jour du spectacle. Nos spectateurs ont reçu leurs billets instantanément et les retraits ont suivi sans friction.",
  },
  {
    id: 't3',
    name: 'Aminata Diop',
    role: 'Coordinatrice · Dakar Talents',
    avatar: '/src/assets/images/security_support_agent_1796506598335.jpg',
    quote:
      "Les candidats partagent directement leur fiche officielle avec leur lien dédié et le classement s'actualise en temps réel. L'accompagnement du support pendant la grande finale a vraiment fait la différence.",
  },
  {
    id: 't4',
    name: 'Sébastien Gbaguidi',
    role: 'Président · Miss Campus Afrique',
    avatar: '/src/assets/images/about_team_meeting_1796506599133.jpg',
    quote:
      "Le vote mixte gratuit et payant nous a permis d'impliquer tous les étudiants dès l'ouverture, tout en finançant la cérémonie grâce aux packs de voix. L'interface mobile est rapide même sur connexion 3G.",
  },
  {
    id: 't5',
    name: 'Chantal Nguema',
    role: 'Productrice · Festival Urban Beat',
    avatar: '/src/assets/images/candidate_portrait_a_1796410277264.jpg',
    quote:
      "Nous avons combiné la vente de pass VIP et le concours du meilleur espoir sur la même plateforme. Avoir toutes les statistiques et nos reversements au même endroit fait gagner des heures précieuses.",
  },
  {
    id: 't6',
    name: 'Ousmane Traoré',
    role: 'Fondateur · Trophee Jeunesse',
    avatar: '/src/assets/images/candidate_portrait_b_1796410277886.jpg',
    quote:
      "Nos partenaires appréciaient surtout la possibilité de masquer temporairement le classement avant la remise des prix. Tout est paramétrable en deux clics et l'export des rapports comptables est immédiat.",
  },
];

export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  organization_id?: string;
  organization_slug?: string;
  organization_name?: string;
  organization_logo?: string;
  country: string;
  city: string;
  category_tag: string;
  type: string;
  vote_mode?: 'free' | 'paid' | 'mixed';
  status: string;
  starts_at: string;
  ends_at: string;
  cover_image: string;
  vote_price: number | null;
  currency: string;
  is_featured: boolean;
  total_votes: number | null;
  candidate_count: number;
  show_countdown: boolean;
  show_participation_gauge: boolean;
  vote_target_goal: number;
  results_hidden?: boolean;
  preview_photos?: string[];
  leader?: {
    name: string;
    photo: string;
    percentage: number | null;
    votes: number | null;
  } | null;
}

export interface HomeData {
  featured: EventSummary | null;
  events: EventSummary[];
  stats: {
    totalVotes: number;
    totalEvents: number;
    liveEvents?: number;
    totalCountries: number;
    totalTickets: number;
  };
  blogPosts: {
    id: string;
    slug: string;
    title: string;
    excerpt: string;
    category: string;
    published_at: string;
    read_time: string;
  }[];
}

const EMPTY_HOME_DATA: HomeData = {
  featured: null,
  events: [],
  stats: { totalVotes: 0, totalEvents: 0, totalCountries: 0, totalTickets: 0 },
  blogPosts: [],
};

export const EventCard: React.FC<{
  ev: EventSummary;
  onOpen: (slug: string) => void;
  onOpenOrganizer?: (orgId: string) => void;
}> = ({ ev, onOpen, onOpenOrganizer }) => {
  const isTicketOnly = ev.type === 'ticket';
  const isDonation = ev.type === 'donation';

  const priceLineLabel = isDonation
    ? 'Faire un don'
    : isTicketOnly
    ? 'Billetterie QR vérifiée'
    : ev.vote_mode === 'free'
    ? 'Vote gratuit'
    : ev.vote_price !== null
    ? `${formatMoney(ev.vote_price, ev.currency)} la voix`
    : 'Vote ouvert';

  const organizerPath = ev.organization_slug || ev.organization_id;
  const canOpenOrg = Boolean(organizerPath && onOpenOrganizer);

  return (
    <article className="vl-vote-card" onClick={() => onOpen(ev.slug)}>
      <div>
        <div className="vl-vote-card-media">
          <img src={ev.cover_image} alt={ev.title} loading="lazy" referrerPolicy="no-referrer" />
          <div className="vl-vote-card-overlays">
            <span className={`vl-card-status-chip ${ev.status === 'live' ? 'is-live' : ''}`}>
              {ev.status === 'live' && <span className="live-dot" />}
              <span>{statusLabel(ev.status)}</span>
            </span>
          </div>
        </div>

        <div className="vl-vote-card-body">
          <h3 className="vl-vote-card-title">{ev.title}</h3>

          <div className="vl-card-meta-list">
            <div className="vl-card-meta-row">
              <Icon name="calendar" size={15} />
              <span>
                Du {formatDateShort(ev.starts_at)} au {formatDateShort(ev.ends_at)}
              </span>
            </div>

            {!isTicketOnly && !isDonation ? (
              <div className="vl-card-meta-row tabular-nums">
                <Icon name="users" size={15} />
                <span>
                  {ev.candidate_count} candidat{ev.candidate_count > 1 ? 's' : ''} en compétition
                  {ev.total_votes !== null ? ` · ${formatNumber(ev.total_votes)} voix` : ''}
                </span>
              </div>
            ) : (
              <div className="vl-card-meta-row">
                <Icon name="mapPin" size={15} />
                <span>
                  {ev.city}, {countryName(ev.country)}
                </span>
              </div>
            )}

            <div className="vl-card-meta-row tabular-nums">
              <Icon name={isTicketOnly ? 'ticket' : 'wallet'} size={15} />
              <span>{priceLineLabel}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="vl-vote-card-bottom">
        <div className="vl-card-org-row">
          <button
            type="button"
            className="vl-card-org-btn"
            style={{ cursor: canOpenOrg ? 'pointer' : 'default' }}
            onClick={(e) => {
              if (canOpenOrg && organizerPath && onOpenOrganizer) {
                e.stopPropagation();
                onOpenOrganizer(organizerPath);
              }
            }}
            title={canOpenOrg ? `Voir le profil de ${ev.organization_name || 'l’organisateur'}` : undefined}
          >
            <OrgAvatar logo={ev.organization_logo} name={ev.organization_name || ev.category_tag} size={32} />
            <span className="vl-card-org-name">{ev.organization_name || ev.category_tag}</span>
          </button>

          {canOpenOrg && (
            <span style={{ color: 'var(--text-soft)', display: 'inline-flex' }} aria-hidden="true">
              <Icon name="chevronRight" size={15} />
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-primary vl-card-cta-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(ev.slug);
          }}
        >
          <span>{isDonation ? 'Faire un don' : isTicketOnly ? "Voir l'événement" : 'Voir le concours'}</span>
          <Icon name="arrowRight" size={15} />
        </button>
      </div>
    </article>
  );
};

export const HomePage: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ config, navigate }) => {
  const [data, setData] = useState<HomeData>(EMPTY_HOME_DATA);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [filterType, setFilterType] = useState<'all' | 'vote' | 'ticket' | 'donation'>('all');
  const [filterCountry, setFilterCountry] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 3;

  useEffect(() => {
    setIsLoading(true);
    setLoadError('');
    apiFetch<HomeData>('/api/home')
      .then((response) => {
        setData(response);
        setLoadError('');
      })
      .catch(() => setLoadError('Les événements ne sont pas disponibles pour le moment. Réessayez plus tard.'))
      .finally(() => setIsLoading(false));
  }, [loadAttempt]);

  const liveEventsCount = data?.stats.liveEvents ?? data?.events.filter((e) => e.status === 'live' && e.type !== 'donation').length ?? 0;

  const filteredEvents = (data?.events || []).filter((ev) => {
    if (filterType === 'vote' && !['vote', 'both'].includes(ev.type)) return false;
    if (filterType === 'ticket' && !['ticket', 'both'].includes(ev.type)) return false;
    if (filterType === 'donation' && ev.type !== 'donation') return false;
    if (filterCountry !== 'all' && ev.country !== filterCountry) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEvents = filteredEvents.slice((safePage - 1) * pageSize, safePage * pageSize);

  const featuredStrip = (data?.events || []).slice(0, 3);

  const headlineWords = ['Votez', 'et', 'réservez', 'vos', 'billets', 'en', 'Afrique.'];

  const benefits = [
    { icon: 'shield', title: 'Paiements sécurisés', text: 'Checkout hébergé pour payer par Mobile Money ou carte, sans saisir vos coordonnées de paiement sur VotesLab.' },
    { icon: 'rocket', title: 'Mise en place rapide', text: 'Créez un événement, configurez votre campagne et partagez-la en quelques étapes.' },
    { icon: 'chart', title: 'Résultats transparents', text: 'Consultez les chiffres et résultats selon les règles de visibilité définies pour votre événement.' },
    { icon: 'share', title: 'Partage facile', text: 'Diffusez un lien public vers votre événement ou directement vers un candidat.' },
    { icon: 'qr', title: 'Billets numériques', text: 'Émettez des billets avec QR code et contrôlez les entrées avec le scanner.' },
    { icon: 'bell', title: 'Notifications par e-mail', text: 'Les participants reçoivent les informations importantes et confirmations liées à leur activité.' },
    { icon: 'wallet', title: 'Campagnes de dons', text: 'Lancez une collecte dédiée, suivez les contributions et partagez son lien.' },
    { icon: 'idCard', title: 'Organisateurs vérifiés', text: 'La vérification d’identité aide à sécuriser les organisations qui publient des événements.' },
  ] as const;

  const partners = [
    { name: 'Bariba Startup Académie', logo: '/assets/partners/bariba-startup-academie.png' },
    { name: 'OnDigital', logo: '/assets/partners/ondigital.png' },
  ];

  const renderPartner = (partner: (typeof partners)[number]) => (
    <div key={partner.name} className="partner-tile">
      <div className="partner-logo-circle">
        <img className="partner-logo" src={partner.logo} alt="" loading="lazy" />
      </div>
      <span>{partner.name}</span>
    </div>
  );

  return (
    <div className="home-page">
      {/* 1. HERO CENTRÉ AVEC GLOBE QUI TOURNE (--ink) */}
      <section className="vl-hero">
        <div className="vl-hero-grid-bg" aria-hidden="true" />
        <BackgroundFloatingIcons variant="dark" />
        <div className="container">
          <div className="vl-hero-centered">
            <div
              className="pill-badge"
              style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.16)',
                color: '#FFFFFF',
              }}
            >
              {isLoading ? (
                <span role="status" aria-live="polite">Chargement des événements en direct…</span>
              ) : loadError ? (
                <span role="status">Événements en direct indisponibles</span>
              ) : (
                <>
                  <span className="live-dot" />
                  <span className="tabular-nums">{liveEventsCount} événement{liveEventsCount > 1 ? 's' : ''} en direct</span>
                </>
              )}
            </div>

            <h1>
              {headlineWords.map((word, idx) => (
                <React.Fragment key={idx}>
                  <span className="hero-word" style={{ animationDelay: `${idx * 40}ms` }}>
                    {word}
                  </span>{' '}
                </React.Fragment>
              ))}
            </h1>

            <p className="text-on-ink-soft" style={{ fontSize: '1.02rem', maxWidth: 560, lineHeight: 1.58 }}>
              La plateforme panafricaine pour des votes en ligne sécurisés, la billetterie QR instantanée et des paiements Mobile Money fiables.
            </p>

            <div className="vl-hero-actions">
              <a href="#evenements-en-cours" className="btn btn-light" style={{ minHeight: 46, padding: '10px 24px' }}>
                Voter maintenant
                <Icon name="arrowRight" size={16} />
              </a>
              <button
                type="button"
                className="btn btn-secondary-dark"
                style={{ minHeight: 46, padding: '10px 24px' }}
                onClick={() => navigate('/inscription')}
              >
                Organiser mon événement
              </button>
            </div>
          </div>

          <RotatingGlobe />
        </div>
      </section>

      {/* 2. ÉVÉNEMENTS EN COURS ET À VENIR (--paper, titres et filtres centrés) */}
      <section id="evenements-en-cours" className="section section-paper">
        <div className="container">
          <Reveal>
            <div className="section-header-center">
              <h2>Événements en cours et à venir</h2>
              <p className="text-soft" style={{ fontSize: '0.96rem' }}>
                Sélectionnez un concours ou un festival pour consulter les nominés, voter ou réserver votre billet.
              </p>
            </div>
          </Reveal>

          <Reveal delay={70}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                justifyContent: 'center',
                alignItems: 'center',
                marginBottom: 28,
              }}
            >
              <div className="filter-pills" style={{ justifyContent: 'center' }}>
                {[
                  { id: 'all' as const, label: 'Tous' },
                  { id: 'vote' as const, label: 'e-vote' },
                  { id: 'ticket' as const, label: 'e-ticket' },
                  { id: 'donation' as const, label: 'Dons' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`filter-pill ${filterType === t.id ? 'is-active' : ''}`}
                    style={{ minHeight: 40, padding: '8px 18px', fontSize: '0.86rem' }}
                    onClick={() => {
                      setFilterType(t.id);
                      setPage(1);
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filtrer par pays"
                className="vl-select"
                style={{ width: 'auto', minHeight: 40, padding: '6px 14px', fontSize: '0.86rem', borderRadius: 999 }}
                value={filterCountry}
                onChange={(e) => {
                  setFilterCountry(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Tous les pays</option>
                {config.countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </Reveal>

          {isLoading ? (
            <div className="vl-card" role="status" aria-live="polite" style={{ padding: 36, textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
              <p className="text-soft">Chargement des événements…</p>
            </div>
          ) : pagedEvents.length === 0 ? (
            <div className="vl-card" style={{ padding: 36, textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
              <h3>
                {loadError
                  ? 'Événements indisponibles'
                  : filterType !== 'all' || filterCountry !== 'all'
                    ? 'Aucun événement trouvé'
                    : 'Aucun événement pour le moment'}
              </h3>
              <p className="text-soft" style={{ marginTop: 6, marginBottom: 16 }}>
                {loadError || 'Les événements à venir apparaîtront ici dès leur publication.'}
              </p>
              {loadError && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
                  Réessayer
                </button>
              )}
              {!loadError && (filterType !== 'all' || filterCountry !== 'all') && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setFilterType('all');
                    setFilterCountry('all');
                    setPage(1);
                  }}
                >
                  Réinitialiser
                </button>
              )}
            </div>
          ) : (
            <>
              <Reveal delay={110}>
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
              </Reveal>

              <div className="vl-pagination" aria-label="Pagination des événements">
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

              <div style={{ textAlign: 'center', marginTop: 14 }}>
                <button type="button" className="btn btn-ghost" onClick={() => navigate('/evenements')}>
                  Voir le catalogue complet <Icon name="arrowRight" size={16} className="btn-arrow" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 3. ÉVÉNEMENTS À LA UNE (--mist, titre centré) */}
      {featuredStrip.length > 0 && (
        <section className="section section-mist">
          <div className="container">
            <Reveal>
              <div className="section-header-center">
                <span className="pill-badge pill-accent">Sélection du moment</span>
                <h2>Événements à la une</h2>
                <p className="text-soft" style={{ fontSize: '0.94rem' }}>
                  Les compétitions et spectacles les plus suivis cette semaine.
                </p>
              </div>

              <div className="events-grid">
                {featuredStrip.map((ev) => (
                  <div
                    key={ev.id}
                    className="vl-card vl-card-interactive"
                    style={{ display: 'flex', gap: 14, padding: 14, alignItems: 'center', cursor: 'pointer' }}
                    onClick={() => navigate(ev.type === 'donation' ? `/don/${ev.slug}` : `/e/${ev.slug}`)}
                  >
                    <img
                      src={ev.cover_image}
                      alt={ev.title}
                      referrerPolicy="no-referrer"
                      style={{ width: 88, height: 88, borderRadius: 16, objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)', fontWeight: 600 }}>
                        {ev.city}, {countryName(ev.country)}
                      </div>
                      <h3 style={{ fontSize: '1rem', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ev.title}
                      </h3>
                      <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                        <strong className="tabular-nums">
                          {ev.vote_price ? `${formatMoney(ev.vote_price, ev.currency)} / vote` : 'Billetterie'}
                        </strong>
                        <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Voter →</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* 4. SÉCURITÉ RENFORCÉE (--paper, 2 cartes 3D + portrait réel central proéminent) */}
      <section className="section section-paper">
        <div className="container">
          <Reveal>
            <div className="section-header-center">
              <h2>Sécurité renforcée</h2>
              <p className="text-soft" style={{ fontSize: '0.98rem' }}>
                La prévention de la fraude et une sécurité solide protègent chaque vote et chaque paiement, pour des résultats dignes de confiance.
              </p>
              <button
                type="button"
                className="btn btn-dark"
                style={{ marginTop: 6 }}
                onClick={() => navigate('/faq')}
              >
                Voir comment nous protégeons les votes
              </button>
            </div>

            <div className="security-cards-grid">
              {/* Carte gauche : Coffre-fort 3D */}
              <div className="security-card">
                <img
                  src="/src/assets/images/security_vault_3d_1796506597377.jpg"
                  alt="Coffre-fort 3D symbolisant la sécurité multicouche"
                  className="security-card-img"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                <div className="security-card-top-scrim">
                  <h3 style={{ fontSize: '1.18rem', color: '#FFFFFF', maxWidth: 230, lineHeight: 1.25 }}>
                    Sécurité multicouche et surveillance 24 h/24
                  </h3>
                </div>
              </div>

              {/* Carte centrale proéminente : Vraie photo conseillère support */}
              <div className="security-card security-card-center">
                <img
                  src="/img/assist-voteslab.jpg"
                  alt="Conseillère d'assistance client 24h/24 et 7j/7"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                <div className="security-card-center-overlay">
                  <h3 style={{ fontSize: '1.22rem', color: '#FFFFFF', lineHeight: 1.26 }}>
                    Assistance client 24 h/24 et 7 j/7, quand vous en avez besoin
                  </h3>
                </div>  
              </div>

              {/* Carte droite : Bouclier 3D */}
              <div className="security-card">
                <img
                  src="/src/assets/images/security_shield_3d_1796506597863.jpg"
                  alt="Bouclier 3D symbolisant le chiffrement et la confidentialité"
                  className="security-card-img"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                <div className="security-card-top-scrim">
                  <h3 style={{ fontSize: '1.18rem', color: '#FFFFFF', maxWidth: 230, lineHeight: 1.25 }}>
                    Chiffrement et confidentialité de premier plan
                  </h3>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 5. NOS PARTENAIRES */}
      <section className="section section-mist">
        <div className="container">
          <Reveal>
            <div className="section-header-center">
              <h2>Nos partenaires</h2>
              <p className="text-soft" style={{ fontSize: '0.95rem' }}>
                Opérateurs Mobile Money, banques, studios et comités qui font confiance à {config.siteName}.
              </p>
            </div>
          </Reveal>
          <div className="partners-grid" role="region" aria-label="Partenaires de confiance">
            {partners.map((partner, index) => (
              <Reveal key={partner.name} delay={index * 100}>
                {renderPartner(partner)}
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 6. CHIFFRES CLÉS (--paper, avant Comment ça marche) */}
      <section className="section section-paper" style={{ overflow: 'hidden' }}>
        <BackgroundFloatingIcons variant="light" />
        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <Reveal>
            <div className="section-header-center">
              <h2>La confiance en chiffres</h2>
              <p className="text-soft" style={{ fontSize: '0.95rem' }}>
                Une infrastructure éprouvée lors des plus grands concours et cérémonies.
              </p>
            </div>
            <div className="stats-grid">
              <div className="vl-card" style={{ padding: 22, textAlign: 'center' }}>
                <div className="text-soft" style={{ fontSize: '0.86rem', fontWeight: 600 }}>Votes vérifiés</div>
                <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: 6 }}>
                  <AnimatedCounter target={data.stats.totalVotes} animate={false} />
                </div>
              </div>
              <div className="vl-card" style={{ padding: 22, textAlign: 'center' }}>
                <div className="text-soft" style={{ fontSize: '0.86rem', fontWeight: 600 }}>Événements</div>
                <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: 6 }}>
                  <AnimatedCounter target={data.stats.totalEvents} animate={false} />
                </div>
              </div>
              <div className="vl-card" style={{ padding: 22, textAlign: 'center' }}>
                <div className="text-soft" style={{ fontSize: '0.86rem', fontWeight: 600 }}>Pays couverts</div>
                <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: 6 }}>
                  <AnimatedCounter target={data.stats.totalCountries} animate={false} />
                </div>
              </div>
              <div className="vl-card" style={{ padding: 22, textAlign: 'center' }}>
                <div className="text-soft" style={{ fontSize: '0.86rem', fontWeight: 600 }}>Billets QR émis</div>
                <div style={{ fontSize: '2.1rem', fontWeight: 800, marginTop: 6 }}>
                  <AnimatedCounter target={data.stats.totalTickets} animate={false} />
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. COMMENT ÇA MARCHE (--ink, textes centrés, étapes 01-03 épurées) */}
      <section className="vl-steps-section">
        <div className="container">
          <Reveal>
            <div className="section-header-center">
              <span className="vl-eyebrow">COMMENT ÇA MARCHE</span>
              <h2 style={{ color: '#FFFFFF' }}>Simple pour les votants, fiable pour les organisateurs</h2>
              <p style={{ fontSize: '0.96rem', color: 'rgba(255, 255, 255, 0.68)' }}>
                Trois étapes simples pour voter ou obtenir votre billet certifié.
              </p>
            </div>

            <div className="vl-steps-grid">
              {[
                {
                  num: '01',
                  title: 'Choisir son candidat ou billet',
                  text: 'Sélectionnez un nominé ou votre pass et lancez le vote en quelques secondes depuis mobile ou ordinateur.',
                },
                {
                  num: '02',
                  title: 'Payer en toute sécurité',
                  text: 'Vous êtes redirigé vers le checkout hébergé pour choisir votre pays et votre moyen de paiement.',
                },
                {
                  num: '03',
                  title: 'Confirmation immédiate',
                  text: 'Les voix sont créditées dès validation opérateur et les billets QR signés sont émis sans délai.',
                },
              ].map((step) => (
                <div key={step.num} className="vl-step-item">
                  <div className="vl-step-badge-row" aria-hidden="true">
                    <span className="vl-step-hairline" />
                    <span className="vl-step-num tabular-nums">{step.num}</span>
                    <span className="vl-step-hairline" />
                  </div>
                  <h3 className="vl-step-title">{step.title}</h3>
                  <p className="vl-step-desc">{step.text}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* 8. TÉMOIGNAGES ORGANISATEURS (--mist, titres centrés + carrousel horizontal) */}
      <section className="section section-mist">
        <div className="container">
          <Reveal>
            <div className="vl-testimonials-header">
              <span className="vl-eyebrow">TÉMOIGNAGES</span>
              <h2>Ils organisent avec {config.siteName}</h2>
            </div>

            <div
              className="vl-testimonials-marquee"
              role="region"
              aria-label="Témoignages des organisateurs, défilement automatique"
              tabIndex={0}
            >
              <div className="vl-testimonials-track">
                <div className="vl-testimonials-group">
                  {TESTIMONIALS.map((t) => (
                    <article key={t.id} className="vl-testimonial-card">
                      <div>
                        <div className="vl-testimonial-quote-mark" aria-hidden="true">&ldquo;</div>
                        <p className="vl-testimonial-text">{t.quote}</p>
                      </div>

                      <div className="vl-testimonial-author">
                        <img
                          src={t.avatar}
                          alt={t.name}
                          className="vl-testimonial-avatar"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink)' }}>{t.name}</div>
                          <div className="text-soft" style={{ fontSize: '0.8rem' }}>{t.role}</div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="vl-testimonials-group vl-testimonials-group--duplicate" aria-hidden="true">
                  {TESTIMONIALS.map((t) => (
                    <article key={t.id} className="vl-testimonial-card">
                      <div>
                        <div className="vl-testimonial-quote-mark" aria-hidden="true">&ldquo;</div>
                        <p className="vl-testimonial-text">{t.quote}</p>
                      </div>

                      <div className="vl-testimonial-author">
                        <img
                          src={t.avatar}
                          alt=""
                          className="vl-testimonial-avatar"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink)' }}>{t.name}</div>
                          <div className="text-soft" style={{ fontSize: '0.8rem' }}>{t.role}</div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 8. ARTICLES RÉCENTS (--paper, déplacés avant le Call-to-Action, avec visuels) */}
      {data?.blogPosts && data.blogPosts.length > 0 && (
        <section className="section section-paper">
          <div className="container">
            <Reveal>
              <div className="section-header-center">
                <span className="pill-badge pill-accent">Ressources</span>
                <h2>Articles récents</h2>
                <p className="text-soft" style={{ fontSize: '0.94rem' }}>
                  Guides pratiques pour réussir vos votes en ligne et vos événements.
                </p>
              </div>
            </Reveal>

            <div className="events-grid">
              {data.blogPosts.map((post, idx) => (
                <Reveal key={post.id} delay={idx * 90}>
                  <article
                    className="vl-card vl-card-interactive"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      height: '100%',
                    }}
                  >
                    <div>
                      <div className="vl-card-media">
                        <img
                          src={ARTICLE_IMAGES[idx % ARTICLE_IMAGES.length]}
                          alt={post.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="vl-card-body">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', color: 'var(--text-soft)', marginBottom: 10 }}>
                          <span className="pill-badge pill-accent" style={{ padding: '3px 10px', fontSize: '0.72rem' }}>
                            {post.category}
                          </span>
                          <span>{post.read_time}</span>
                        </div>
                        <h3 style={{ fontSize: '1.08rem', marginBottom: 8, lineHeight: 1.28 }}>{post.title}</h3>
                        <p className="text-soft" style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>{post.excerpt}</p>
                      </div>
                    </div>
                    <div
                      style={{
                        padding: '12px 18px 14px',
                        borderTop: '1px solid var(--line)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.8rem',
                        color: 'var(--text-soft)',
                      }}
                    >
                      <span>{formatDateShort(post.published_at)}</span>
                      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Guide VotesLab</span>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. CALL TO ACTION JUSTE AVANT LE FOOTER (Centré, arcs lumineux violet #8A4CF3) */}
      <section className="vl-cta-section">
        <div className="vl-cta-glow-bg" aria-hidden="true" />
        <div className="vl-cta-arc is-left" aria-hidden="true" />
        <div className="vl-cta-arc is-right" aria-hidden="true" />
        <div className="container">
          <Reveal>
            <div className="vl-cta-center">
              <div className="vl-cta-badge-row">
                <span className="vl-cta-line is-left" aria-hidden="true" />
                <span className="vl-cta-diamond" aria-hidden="true" />
                <span className="vl-cta-badge">Rejoindre {config.siteName}</span>
                <span className="vl-cta-diamond" aria-hidden="true" />
                <span className="vl-cta-line is-right" aria-hidden="true" />
              </div>

              <h2 className="vl-cta-title">
                Prêt à lancer votre prochain événement ?
              </h2>

              <p className="vl-cta-sub">
                Créez votre campagne de vote en ligne ou votre billetterie QR en quelques minutes. Encaissements Mobile Money automatisés et retraits rapides.
              </p>

              <button type="button" className="vl-cta-btn" onClick={() => navigate('/inscription')}>
                <span>Créer mon compte</span>
                <Icon name="arrowRight" size={17} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="vl-benefits-section">
        <div className="container">
          <Reveal>
            <div className="vl-benefits-heading">
              <p className="dash-eyebrow">Une plateforme, plusieurs usages</p>
              <h2>Pourquoi choisir VotesLab</h2>
              <p>Les outils essentiels pour organiser, mobiliser et accueillir votre communauté.</p>
            </div>
          </Reveal>
          <div className="vl-benefits-grid">
            {benefits.map((benefit, index) => (
              <Reveal
                key={benefit.title}
                delay={index * 55}
                style={{
                  gridColumn: [0, 5].includes(index) ? 'span 2' : 'span 1',
                  gridRow: index === 0 ? 'span 2' : undefined,
                }}
              >
                <article className={`vl-benefit-card vl-benefit-card-${index + 1}`}>
                  <span className="vl-benefit-icon"><Icon name={benefit.icon} size={23} /></span>
                  <h3>{benefit.title}</h3>
                  <p>{benefit.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <div className="vl-benefits-cta">
              <div>
                <span>Votre prochain événement commence ici</span>
                <h3>Prêt à vous lancer ?</h3>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/inscription')}>
                Organiser mon événement <Icon name="arrowRight" size={17} />
              </button>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
};

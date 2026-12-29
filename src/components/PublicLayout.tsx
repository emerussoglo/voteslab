import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { countryName, formatMoney, statusLabel, typeLabel } from '../lib/format';
import { Icon } from './Icons';
import { ChatAssistant } from './ChatAssistant';
import { useSessionContext } from './SessionContext';
import { CONTACT_PHONE } from '../../lib/constants';

export interface AppConfig {
  siteName: string;
  voteMinAmount: number;
  countries: {
    code: string;
    name: string;
    currency: string;
    operators: { id: string; name: string; label: string }[];
  }[];
  legal: {
    company: string;
    email: string;
    phone: string;
    address: string;
  };
}

interface SearchEventItem {
  id: string;
  slug: string;
  title: string;
  city: string;
  country: string;
  category_tag: string;
  type: string;
  status: string;
  cover_image: string;
  vote_price: number | null;
  currency: string;
}

interface PublicLayoutProps {
  config: AppConfig;
  currentPath: string;
  navigate: (path: string) => void;
  darkHeader?: boolean;
  children: React.ReactNode;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  config,
  currentPath,
  navigate,
  darkHeader = false,
  children,
}) => {
  const { dashboardHref, setDashboardHref } = useSessionContext();
  const [scrolled, setScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchEvents, setSearchEvents] = useState<SearchEventItem[]>([]);
  const [searchError, setSearchError] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncSessionAfterHistoryRestore = async (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      try {
        const { user } = await apiFetch<{ user: { platform_role: string } | null }>('/api/auth/me');
        setDashboardHref(
          !user ? null : user.platform_role === 'super_admin'
            ? '/admin'
            : user.platform_role === 'user'
              ? '/dashboard/scanner'
              : '/dashboard',
        );
      } catch (error) {
        console.error('Could not refresh the session after browser history navigation:', error);
      }
    };
    window.addEventListener('pageshow', syncSessionAfterHistoryRestore);
    return () => window.removeEventListener('pageshow', syncSessionAfterHistoryRestore);
  }, [setDashboardHref]);

  useEffect(() => {
    apiFetch<{ events: SearchEventItem[] }>('/api/home')
      .then((response) => {
        setSearchEvents(response.events);
        setSearchError('');
      })
      .catch((err) => {
        setSearchEvents([]);
        setSearchError((err as Error).message);
      });
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
      setShowBackToTop(window.scrollY > 320);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [searchOpen]);

  const navItems = [
    { label: 'Accueil', path: '/' },
    { label: 'Entreprise', path: '/entreprise' },
    { label: 'Couverture', path: '/couverture' },
    { label: 'Événements', path: '/evenements' },
    { label: 'Tarifs', path: '/tarifs' },
    { label: 'FAQ', path: '/faq' },
  ];

  const drawerItems = [
    { label: 'Accueil', path: '/' },
    { label: 'Entreprise', path: '/entreprise' },
    { label: 'Couverture', path: '/couverture' },
    { label: 'Événements', path: '/evenements' },
    { label: 'Tarifs', path: '/tarifs' },
    { label: 'Vérifier un billet', path: '/verifier' },
    { label: 'FAQ', path: '/faq' },
  ];

  const handleNav = (path: string) => {
    setDrawerOpen(false);
    setSearchOpen(false);
    navigate(path);
  };

  const openSearch = () => {
    setDrawerOpen(false);
    setSearchOpen(true);
  };

  const filteredSearchEvents = searchEvents.filter((ev) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.city.toLowerCase().includes(q) ||
      ev.category_tag.toLowerCase().includes(q) ||
      countryName(ev.country).toLowerCase().includes(q) ||
      typeLabel(ev.type).toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className={`vl-header ${darkHeader ? 'is-dark' : ''} ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="container">
          <div className="vl-navbar-inner">
            <div className="vl-navbar-left">
              <a
                href="/"
                className="vl-brand"
                onClick={(e) => {
                  e.preventDefault();
                  handleNav('/');
                }}
              >
                <img className="vl-brand-logo" src="/img/logovoteslab.png" alt={config.siteName} />
              </a>

              <nav className="vl-nav-links" aria-label="Navigation principale">
                {navItems.map((item) => (
                  <a
                    key={item.path}
                    href={item.path}
                    className={`vl-nav-link ${currentPath === item.path ? 'is-active' : ''}`}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav(item.path);
                    }}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>

            <div className="vl-nav-actions">
              <button
                type="button"
                className="vl-nav-search-btn"
                aria-label="Rechercher un événement"
                title="Rechercher un événement"
                onClick={openSearch}
              >
                <Icon name="search" size={16} />
              </button>

              {dashboardHref ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ minHeight: 38, padding: '8px 18px', fontSize: '0.86rem', borderRadius: 11 }}
                  onClick={() => handleNav(dashboardHref)}
                >
                  Accéder au dashboard
                </button>
              ) : (
                <>
              <a
                href="/connexion"
                className="vl-nav-login-link"
                onClick={(e) => {
                  e.preventDefault();
                  handleNav('/connexion');
                }}
              >
                Connexion
              </a>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ minHeight: 38, padding: '8px 18px', fontSize: '0.86rem', borderRadius: 11 }}
                onClick={() => handleNav('/inscription')}
              >
                S&apos;inscrire
              </button>
                </>
              )}
            </div>

            <div className="vl-mobile-actions">
              <button
                type="button"
                className="vl-mobile-toggle"
                aria-label="Rechercher un événement"
                onClick={openSearch}
              >
                <Icon name="search" size={18} />
              </button>
              <button
                type="button"
                className="vl-mobile-toggle"
                aria-label="Ouvrir le menu"
                onClick={() => setDrawerOpen(true)}
              >
                <Icon name="menu" size={19} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Floating Blur Search Overlay */}
      {searchOpen && (
        <div
          className="vl-search-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Recherche d'événements"
          onClick={() => setSearchOpen(false)}
        >
          <div className="vl-search-modal" onClick={(e) => e.stopPropagation()}>
            <div className="vl-search-input-bar">
              <span style={{ color: 'var(--text-soft)', display: 'flex', flexShrink: 0 }}>
                <Icon name="search" size={19} />
              </span>
              <input
                ref={searchInputRef}
                type="search"
                className="vl-search-input-field"
                placeholder="Rechercher un événement, une ville..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Effacer le texte"
                  className="vl-search-clear-btn"
                  onClick={() => setSearchQuery('')}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
              <button
                type="button"
                aria-label="Fermer la recherche"
                title="Fermer"
                className="vl-search-close-btn"
                onClick={() => setSearchOpen(false)}
              >
                <Icon name="close" size={17} />
              </button>
            </div>

            <div className="vl-search-results">
              <div
                style={{
                  padding: '4px 10px 6px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-soft)',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>
                  {searchQuery.trim()
                    ? `${filteredSearchEvents.length} résultat${filteredSearchEvents.length > 1 ? 's' : ''}`
                    : 'Événements proposés'}
                </span>
                <span>Cliquez pour ouvrir</span>
              </div>

              {filteredSearchEvents.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center' }}>
                  <p style={{ fontWeight: 700, marginBottom: 4 }}>
                    {searchError ? 'Recherche indisponible' : 'Aucun événement correspondant'}
                  </p>
                  <p className="text-soft" style={{ fontSize: '0.88rem' }}>
                    {searchError || 'Essayez un autre nom d’événement, une ville ou un pays.'}
                  </p>
                </div>
              ) : (
                filteredSearchEvents.slice(0, 8).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="vl-search-item"
                    onClick={() => handleNav(ev.type === 'donation' ? `/don/${ev.slug}` : `/e/${ev.slug}`)}
                  >
                    <img
                      src={ev.cover_image}
                      alt={ev.title}
                      className="vl-search-thumb"
                      referrerPolicy="no-referrer"
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ev.title}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', marginTop: 2, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span>{ev.city}, {countryName(ev.country)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{statusLabel(ev.status)}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent)' }} className="tabular-nums">
                        {ev.vote_price !== null && ev.type !== 'ticket'
                          ? `${formatMoney(ev.vote_price, ev.currency)} / vote`
                          : 'Billetterie'}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                        {typeLabel(ev.type)}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {drawerOpen && (
        <div className="vl-drawer" role="dialog" aria-modal="true" aria-label="Menu mobile">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="vl-brand">
                <img className="vl-brand-logo" src="/img/logovoteslab.png" alt={config.siteName} />
              </span>
              <button
                type="button"
                className="vl-mobile-toggle"
                aria-label="Fermer le menu"
                onClick={() => setDrawerOpen(false)}
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="vl-drawer-links">
              {drawerItems.map((item) => (
                <a
                  key={item.path}
                  href={item.path}
                  className="vl-drawer-link"
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.path);
                  }}
                >
                  <span>{item.label}</span>
                  <span style={{ color: 'var(--text-soft)', fontSize: '1.1rem' }} aria-hidden="true">›</span>
                </a>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 24 }}>
            <button
              type="button"
              className="btn btn-dark"
              style={{ width: '100%' }}
              onClick={() => handleNav('/evenements')}
            >
              Voter maintenant
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={() => handleNav(dashboardHref || '/inscription')}
            >
              {dashboardHref ? 'Accéder au dashboard' : 'Organiser un événement'}
            </button>
            {!dashboardHref && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%', color: 'var(--ink)' }}
                onClick={() => handleNav('/connexion')}
              >
                Connexion
              </button>
            )}
          </div>
        </div>
      )}

      <main style={{ flex: 1 }}>{children}</main>

      {/* Back to top button */}
      <button
        type="button"
        aria-label="Retour en haut de la page"
        title="Haut de page"
        className={`vl-back-to-top ${showBackToTop ? 'is-visible' : ''}`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <Icon name="arrowUp" size={18} />
      </button>

      <ChatAssistant />

      <footer className="vl-footer">
        <div className="container">
          <div className="vl-footer-top">
            {/* Logo Marque */}
            <a
              href="/"
              className="vl-brand"
              style={{ color: 'var(--paper)' }}
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
            >
              <img className="vl-brand-logo vl-brand-logo-footer" src="/img/logovoteslab.png" alt={config.siteName} />
            </a>

            {/* Colonnes compactes de liens horizontales */}
            <nav className="vl-footer-cols" aria-label="Navigation pied de page">
              <div className="vl-footer-links-col">
                <a href="/evenements" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/evenements'); }}>
                  Événements
                </a>
                <a href="/couverture" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/couverture'); }}>
                  Couverture
                </a>
              </div>
              <div className="vl-footer-links-col">
                <a href="/entreprise" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/entreprise'); }}>
                  Entreprise
                </a>
                <a href="/verifier" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/verifier'); }}>
                  Vérifier un billet
                </a>
              </div>
              <div className="vl-footer-links-col">
                <a href="/faq" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/faq'); }}>
                  FAQ
                </a>
                <a href="/tarifs" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/tarifs'); }}>
                  Tarifs
                </a>
                <a href="/contact" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/contact'); }}>
                  Contact
                </a>
              </div>
              <div className="vl-footer-links-col">
                <a href="/conditions" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/conditions'); }}>
                  Conditions
                </a>
                <a href="/confidentialite" className="footer-link" onClick={(e) => { e.preventDefault(); navigate('/confidentialite'); }}>
                  Confidentialité
                </a>
              </div>
            </nav>

            {/* Réseaux sociaux + Interroger une IA */}
            <div className="vl-footer-right">
              <div className="vl-footer-social-block">
                <span id="footer-social-label" className="vl-footer-social-label">
                  Suivez-nous sur les réseaux sociaux
                </span>
                <div className="vl-footer-socials" role="group" aria-labelledby="footer-social-label">
                  <a
                    href="https://www.tiktok.com/@voteslab"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TikTok VotesLab"
                    className="vl-footer-social-btn"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M19.6 7.2a5.7 5.7 0 0 1-3.5-1.2v8.1a6.1 6.1 0 1 1-6.1-6.1c.4 0 .8 0 1.2.1v3.4a2.8 2.8 0 1 0 1.8 2.6V2.5h3.4c.2 2 1.6 3.6 3.5 4v.7h-.3Z" />
                    </svg>
                  </a>
                  <a
                    href="https://www.instagram.com/voteslab"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram VotesLab"
                    className="vl-footer-social-btn"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                    </svg>
                  </a>
                </div>
              </div>

              <div className="vl-footer-ai-block">
                <span className="vl-footer-ai-label">Interroger une IA :</span>
                {(() => {
                  const aiPrompt =
                    `Consultez www.voteslab.com et résumez clairement les services de ${config.siteName} : votes en ligne, billetterie numérique, dons et cagnottes en Afrique. ` +
                    'Présentez les fonctionnalités de vote, les billets QR, les collectes, les paiements, la transparence et les outils de suivi. ' +
                    'N’inventez pas de chiffres ni de pourcentages absents du site.';
                  return (
                    
<div className="vl-footer-ai-row">
  <a
    href={`https://chatgpt.com/?q=${encodeURIComponent(aiPrompt)}`}
    target="_blank"
    rel="noopener noreferrer"
    className="vl-footer-ai-btn vl-ai-chatgpt"
    title="Demander à ChatGPT"
    aria-label="Interroger ChatGPT sur VotesLab"
  >
    <img
      src="https://cdn.freebiesupply.com/logos/large/2x/chatgpt-symbol.png"
      alt="ChatGPT"
    />
  </a>

  <a
    href={`https://claude.ai/new?q=${encodeURIComponent(aiPrompt)}`}
    target="_blank"
    rel="noopener noreferrer"
    className="vl-footer-ai-btn vl-ai-claude"
    title="Demander à Claude"
    aria-label="Interroger Claude sur VotesLab"
  >
    <img
      src="https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Claude_AI_symbol.svg/3840px-Claude_AI_symbol.svg.png"
      alt="Claude"
    />
  </a>

  <a
    href={`https://gemini.google.com/app?q=${encodeURIComponent(aiPrompt)}`}
    target="_blank"
    rel="noopener noreferrer"
    className="vl-footer-ai-btn vl-ai-gemini"
    title="Demander à Gemini"
    aria-label="Interroger Gemini sur VotesLab"
  >
    <img
      src="https://upload.wikimedia.org/wikipedia/commons/8/8a/Google_Gemini_logo.svg"
      alt="Gemini"
    />
  </a>
</div>

                  );
                })()}
              </div>
            </div>
          </div>

          <div className="vl-footer-bottom">
            <span>© {new Date().getFullYear()} {config.siteName} · {config.legal.company}</span>
            <span>
              <a href={`mailto:${config.legal.email}`} className="footer-link" style={{ fontSize: '0.8rem' }}>
                {config.legal.email}
              </a>
              {' · '}
              <a href={`tel:${CONTACT_PHONE.replace(/\s+/g, '')}`} className="footer-link" style={{ fontSize: '0.8rem' }}>
                {CONTACT_PHONE}
              </a>
            </span>
            <a href="/mentions-legales" className="footer-link" style={{ fontSize: '0.8rem' }} onClick={(e) => { e.preventDefault(); navigate('/mentions-legales'); }}>
              Mentions légales
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

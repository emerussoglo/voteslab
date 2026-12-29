import React, { useState } from 'react';
import type { AppConfig } from '../components/PublicLayout';

interface CountryCoverage {
  code: string;
  name: string;
  currencyName: string;
  currencyCode: string;
  hasEvents?: boolean;
}

const AFRICA_COUNTRIES: CountryCoverage[] = [
  { code: 'GH', name: 'Ghana', currencyName: 'Cédi ghanéen', currencyCode: 'GHS' },
  { code: 'NG', name: 'Nigeria', currencyName: 'Naira nigérian', currencyCode: 'NGN' },
  { code: 'CI', name: "Côte d'Ivoire", currencyName: 'Franc CFA (BCEAO)', currencyCode: 'XOF', hasEvents: true },
  { code: 'SN', name: 'Sénégal', currencyName: 'Franc CFA (BCEAO)', currencyCode: 'XOF', hasEvents: true },
  { code: 'BJ', name: 'Bénin', currencyName: 'Franc CFA (BCEAO)', currencyCode: 'XOF', hasEvents: true },
  { code: 'TG', name: 'Togo', currencyName: 'Franc CFA (BCEAO)', currencyCode: 'XOF', hasEvents: true },
  { code: 'BF', name: 'Burkina Faso', currencyName: 'Franc CFA (BCEAO)', currencyCode: 'XOF', hasEvents: true },
  { code: 'CM', name: 'Cameroun', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF', hasEvents: true },
  { code: 'KE', name: 'Kenya', currencyName: 'Shilling kényan', currencyCode: 'KES' },
  { code: 'ZA', name: 'Afrique du Sud', currencyName: 'Rand sud-africain', currencyCode: 'ZAR' },
  { code: 'EG', name: 'Égypte', currencyName: 'Livre égyptienne', currencyCode: 'EGP' },
  { code: 'RW', name: 'Rwanda', currencyName: 'Franc rwandais', currencyCode: 'RWF' },
  { code: 'TZ', name: 'Tanzanie', currencyName: 'Shilling tanzanien', currencyCode: 'TZS' },
  { code: 'UG', name: 'Ouganda', currencyName: 'Shilling ougandais', currencyCode: 'UGX' },
  { code: 'CF', name: 'République centrafricaine', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF' },
  { code: 'TD', name: 'Tchad', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF' },
  { code: 'CG', name: 'Congo-Brazzaville', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF' },
  { code: 'GQ', name: 'Guinée équatoriale', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF' },
  { code: 'GA', name: 'Gabon', currencyName: 'Franc CFA (BEAC)', currencyCode: 'XAF' },
  { code: 'MW', name: 'Malawi', currencyName: 'Kwacha malawite', currencyCode: 'MWK' },
];

const WORLD_COUNTRIES: CountryCoverage[] = [
  { code: 'US', name: 'États-Unis', currencyName: 'Dollar des États-Unis', currencyCode: 'USD' },
  { code: 'EU', name: 'Zone euro', currencyName: 'Euro · 20 pays', currencyCode: 'EUR' },
  { code: 'GB', name: 'Royaume-Uni', currencyName: 'Livre sterling', currencyCode: 'GBP' },
  { code: 'CA', name: 'Canada', currencyName: 'Dollar canadien', currencyCode: 'CAD' },
  { code: 'AU', name: 'Australie', currencyName: 'Dollar australien', currencyCode: 'AUD' },
];

const EUROZONE_COUNTRIES = [
  'Allemagne', 'Autriche', 'Belgique', 'Chypre', 'Croatie', 'Espagne', 'Estonie',
  'Finlande', 'France', 'Grèce', 'Irlande', 'Italie', 'Lettonie', 'Lituanie',
  'Luxembourg', 'Malte', 'Pays-Bas', 'Portugal', 'Slovaquie', 'Slovénie',
];

const CountryFlagSvg: React.FC<{ code: string }> = ({ code }) => {
  switch (code) {
    case 'GH':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#CF0921" />
          <rect width="36" height="12" y="12" fill="#FCD116" />
          <rect width="36" height="12" y="24" fill="#006B3F" />
          <polygon points="18,13 19.3,16.8 23.2,16.8 20,19.1 21.2,22.8 18,20.5 14.8,22.8 16,19.1 12.8,16.8 16.7,16.8" fill="#000000" />
        </svg>
      );
    case 'NG':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="12" height="36" x="0" fill="#008751" />
          <rect width="12" height="36" x="12" fill="#FFFFFF" />
          <rect width="12" height="36" x="24" fill="#008751" />
        </svg>
      );
    case 'CI':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="12" height="36" x="0" fill="#F77F00" />
          <rect width="12" height="36" x="12" fill="#FFFFFF" />
          <rect width="12" height="36" x="24" fill="#009E60" />
        </svg>
      );
    case 'SN':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="12" height="36" x="0" fill="#00853F" />
          <rect width="12" height="36" x="12" fill="#FDEF42" />
          <rect width="12" height="36" x="24" fill="#E31B23" />
          <polygon points="18,13 19.2,16.6 22.8,16.6 19.9,18.8 21,22.2 18,20.1 15,22.2 16.1,18.8 13.2,16.6 16.8,16.6" fill="#00853F" />
        </svg>
      );
    case 'BJ':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="14" height="36" x="0" fill="#008751" />
          <rect width="22" height="18" x="14" y="0" fill="#FCD116" />
          <rect width="22" height="18" x="14" y="18" fill="#E8112D" />
        </svg>
      );
    case 'TG':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="36" fill="#006A4E" />
          <rect width="36" height="7" y="7" fill="#FFCE00" />
          <rect width="36" height="7" y="21" fill="#FFCE00" />
          <rect width="16" height="18" x="0" y="0" fill="#D21034" />
          <polygon points="8,4 9.2,7.5 12.8,7.5 9.9,9.6 11,13 8,10.9 5,13 6.1,9.6 3.2,7.5 6.8,7.5" fill="#FFFFFF" />
        </svg>
      );
    case 'BF':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="18" y="0" fill="#EF2B2D" />
          <rect width="36" height="18" y="18" fill="#009E49" />
          <polygon points="18,12 19.5,16.2 23.8,16.2 20.3,18.7 21.6,22.8 18,20.3 14.4,22.8 15.7,18.7 12.2,16.2 16.5,16.2" fill="#FCD116" />
        </svg>
      );
    case 'CM':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="12" height="36" x="0" fill="#007A5E" />
          <rect width="12" height="36" x="12" fill="#CE1126" />
          <rect width="12" height="36" x="24" fill="#FCD116" />
          <polygon points="18,13 19.2,16.6 22.8,16.6 19.9,18.8 21,22.2 18,20.1 15,22.2 16.1,18.8 13.2,16.6 16.8,16.6" fill="#FCD116" />
        </svg>
      );
    case 'KE':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="10" y="0" fill="#000000" />
          <rect width="36" height="2" y="10" fill="#FFFFFF" />
          <rect width="36" height="12" y="12" fill="#BB0000" />
          <rect width="36" height="2" y="24" fill="#FFFFFF" />
          <rect width="36" height="10" y="26" fill="#006600" />
          <ellipse cx="18" cy="18" rx="4.5" ry="7.5" fill="#BB0000" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );
    case 'ZA':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="18" y="0" fill="#E03C31" />
          <rect width="36" height="18" y="18" fill="#001489" />
          <polygon points="0,0 16,18 0,36" fill="#000000" />
          <path d="M0,4 L14,18 L0,32 M14,18 L36,18" stroke="#007749" strokeWidth="7" fill="none" />
          <path d="M0,8 L10,18 L0,28" stroke="#FFB81C" strokeWidth="2.5" fill="none" />
        </svg>
      );
    case 'EG':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#CE1126" />
          <rect width="36" height="12" y="12" fill="#FFFFFF" />
          <rect width="36" height="12" y="24" fill="#000000" />
          <circle cx="18" cy="18" r="3" fill="#C09300" />
        </svg>
      );
    case 'RW':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="18" y="0" fill="#00A1DE" />
          <rect width="36" height="9" y="18" fill="#FAD201" />
          <rect width="36" height="9" y="27" fill="#20603D" />
          <circle cx="26" cy="9" r="3.5" fill="#FAD201" />
        </svg>
      );
    case 'TZ':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <polygon points="0,0 36,0 0,36" fill="#1EB53A" />
          <polygon points="36,0 36,36 0,36" fill="#00A3DD" />
          <line x1="0" y1="36" x2="36" y2="0" stroke="#FCD116" strokeWidth="10" />
          <line x1="0" y1="36" x2="36" y2="0" stroke="#000000" strokeWidth="6" />
        </svg>
      );
    case 'UG':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="6" y="0" fill="#000000" />
          <rect width="36" height="6" y="6" fill="#FCDC04" />
          <rect width="36" height="6" y="12" fill="#D90000" />
          <rect width="36" height="6" y="18" fill="#000000" />
          <rect width="36" height="6" y="24" fill="#FCDC04" />
          <rect width="36" height="6" y="30" fill="#D90000" />
          <circle cx="18" cy="18" r="5" fill="#FFFFFF" />
          <circle cx="18" cy="17.5" r="2.2" fill="#D90000" />
        </svg>
      );
    case 'CF':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="9" y="0" fill="#003082" />
          <rect width="36" height="9" y="9" fill="#FFFFFF" />
          <rect width="36" height="9" y="18" fill="#289728" />
          <rect width="36" height="9" y="27" fill="#FFCE00" />
          <rect width="7" height="36" x="14.5" fill="#D21034" />
          <circle cx="7" cy="4.5" r="2.5" fill="#FFCE00" />
        </svg>
      );
    case 'TD':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="12" height="36" x="0" fill="#002664" />
          <rect width="12" height="36" x="12" fill="#FECB00" />
          <rect width="12" height="36" x="24" fill="#C60C30" />
        </svg>
      );
    case 'CG':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <polygon points="0,0 32,0 0,32" fill="#009543" />
          <polygon points="36,4 36,36 4,36" fill="#DC241F" />
          <line x1="0" y1="36" x2="36" y2="0" stroke="#FBDE4A" strokeWidth="10" />
        </svg>
      );
    case 'GQ':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#3E9A00" />
          <rect width="36" height="12" y="12" fill="#FFFFFF" />
          <rect width="36" height="12" y="24" fill="#E32118" />
          <polygon points="0,0 14,18 0,36" fill="#0073CE" />
        </svg>
      );
    case 'GA':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#009E60" />
          <rect width="36" height="12" y="12" fill="#FCD116" />
          <rect width="36" height="12" y="24" fill="#3A75C4" />
        </svg>
      );
    case 'MW':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="12" y="0" fill="#000000" />
          <rect width="36" height="12" y="12" fill="#CE1126" />
          <rect width="36" height="12" y="24" fill="#339E35" />
          <path d="M11,12 A7,7 0 0,1 25,12 Z" fill="#CE1126" />
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="36" fill="#FFFFFF" />
          {[0, 6, 12, 18, 24, 30].map((y) => (
            <rect key={y} width="36" height="3" y={y} fill="#B22234" />
          ))}
          <rect width="18" height="18" fill="#3C3B6E" />
          <circle cx="6" cy="6" r="1.3" fill="#FFFFFF" />
          <circle cx="12" cy="6" r="1.3" fill="#FFFFFF" />
          <circle cx="9" cy="10" r="1.3" fill="#FFFFFF" />
          <circle cx="6" cy="14" r="1.3" fill="#FFFFFF" />
          <circle cx="12" cy="14" r="1.3" fill="#FFFFFF" />
        </svg>
      );
    case 'EU':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="36" fill="#003399" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x = 18 + Math.cos(rad) * 10;
            const y = 18 + Math.sin(rad) * 10;
            return <circle key={deg} cx={x} cy={y} r="1.4" fill="#FFCC00" />;
          })}
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="36" fill="#012169" />
          <line x1="0" y1="0" x2="36" y2="36" stroke="#FFFFFF" strokeWidth="6" />
          <line x1="36" y1="0" x2="0" y2="36" stroke="#FFFFFF" strokeWidth="6" />
          <line x1="0" y1="0" x2="36" y2="36" stroke="#C8102E" strokeWidth="3" />
          <line x1="36" y1="0" x2="0" y2="36" stroke="#C8102E" strokeWidth="3" />
          <rect width="36" height="8" y="14" fill="#FFFFFF" />
          <rect width="8" height="36" x="14" fill="#FFFFFF" />
          <rect width="36" height="5" y="15.5" fill="#C8102E" />
          <rect width="5" height="36" x="15.5" fill="#C8102E" />
        </svg>
      );
    case 'CA':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="9" height="36" x="0" fill="#D80621" />
          <rect width="18" height="36" x="9" fill="#FFFFFF" />
          <rect width="9" height="36" x="27" fill="#D80621" />
          <polygon points="18,10 20,15 24,14 21,18 23,20 19,20 19,25 17,25 17,20 13,20 15,18 12,14 16,15" fill="#D80621" />
        </svg>
      );
    case 'AU':
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <rect width="36" height="36" fill="#00008B" />
          <rect width="18" height="14" fill="#012169" />
          <rect width="18" height="3" y="5.5" fill="#FFFFFF" />
          <rect width="3" height="14" x="7.5" fill="#FFFFFF" />
          <rect width="18" height="1.6" y="6.2" fill="#C8102E" />
          <rect width="1.6" height="14" x="8.2" fill="#C8102E" />
          <circle cx="27" cy="11" r="1.5" fill="#FFFFFF" />
          <circle cx="23" cy="18" r="1.5" fill="#FFFFFF" />
          <circle cx="29" cy="22" r="1.5" fill="#FFFFFF" />
          <circle cx="25" cy="27" r="1.8" fill="#FFFFFF" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
          <circle cx="18" cy="18" r="16" fill="#E3E6EC" />
        </svg>
      );
  }
};

export const CoveragePage: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ navigate }) => {
  const [showEuroInfo, setShowEuroInfo] = useState(false);

  return (
    <div>
      {/* Dark Hero Banner */}
      <section className="vl-page-hero">
        <div className="container">
          <div className="vl-page-hero-inner">
            <h1>Votez, réservez ou soutenez où que vous soyez</h1>
            <p className="text-on-ink-soft" style={{ fontSize: '1.04rem', maxWidth: 560, lineHeight: 1.55 }}>
              Les moyens disponibles varient selon le pays. Consultez les options Mobile Money, cartes et dispositifs pris en charge.
            </p>
          </div>
        </div>
      </section>

      {/* Main White Content */}
      <section className="section section-paper">
        <div className="container" style={{ maxWidth: 1020 }}>
          {/* Section 1: Afrique */}
          <div style={{ marginBottom: 48 }}>
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', marginBottom: 22 }}>Afrique</h2>

            <div className="coverage-grid">
              {AFRICA_COUNTRIES.map((c) => (
                <div
                  key={c.code}
                  className="coverage-card"
                  style={c.hasEvents ? { cursor: 'pointer' } : undefined}
                  onClick={c.hasEvents ? () => navigate(`/evenements?country=${c.code}`) : undefined}
                  role={c.hasEvents ? 'button' : undefined}
                  tabIndex={c.hasEvents ? 0 : undefined}
                  onKeyDown={
                    c.hasEvents
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate(`/evenements?country=${c.code}`);
                          }
                        }
                      : undefined
                  }
                  title={c.hasEvents ? `Voir les événements en ${c.name}` : `${c.name} (${c.currencyCode})`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div className="coverage-flag">
                      <CountryFlagSvg code={c.code} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.93rem', color: 'var(--ink)', lineHeight: 1.25 }}>
                        {c.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', marginTop: 2 }}>
                        {c.currencyName}
                      </div>
                    </div>
                  </div>
                  <span
                    className="tabular-nums"
                    style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-soft)', flexShrink: 0 }}
                  >
                    {c.currencyCode}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Reste du monde */}
          <div>
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', marginBottom: 22 }}>Reste du monde</h2>

            <div className="coverage-grid">
              {WORLD_COUNTRIES.map((c) => (
                <div key={c.code} className="coverage-card" style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div className="coverage-flag">
                      <CountryFlagSvg code={c.code} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.93rem', color: 'var(--ink)', lineHeight: 1.25 }}>
                        {c.name}
                      </div>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-soft)',
                          marginTop: 2,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        {c.code === 'EU' ? (
                          <button
                            type="button"
                            onClick={() => setShowEuroInfo((v) => !v)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: 'var(--text-soft)',
                              textDecoration: 'underline',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: '0.78rem',
                            }}
                          >
                            <span>Euro · 20 pays</span>
                            <span
                              aria-label="Voir les 20 pays de la zone euro"
                              style={{
                                width: 15,
                                height: 15,
                                borderRadius: '50%',
                                border: '1px solid var(--text-soft)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.65rem',
                                fontWeight: 700,
                              }}
                            >
                              i
                            </span>
                          </button>
                        ) : (
                          <span>{c.currencyName}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className="tabular-nums"
                    style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-soft)', flexShrink: 0 }}
                  >
                    {c.currencyCode}
                  </span>
                </div>
              ))}

              {/* Dark Highlight Card: +100 autres devises */}
              <div className="coverage-card coverage-card-dark">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.93rem', color: '#FFFFFF', lineHeight: 1.25 }}>
                    Plus de 100 autres devises
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.72)', marginTop: 3 }}>
                    Par carte internationale, depuis partout ailleurs.
                  </div>
                </div>
              </div>

              {/* Crypto Card */}
              <div className="coverage-card">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.93rem', color: 'var(--ink)', lineHeight: 1.25 }}>
                    Crypto
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', marginTop: 2 }}>
                    Voter en cryptomonnaie.
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    color: 'var(--text-soft)',
                    backgroundColor: 'var(--paper)',
                    border: '1px solid var(--line)',
                    borderRadius: 999,
                    padding: '4px 10px',
                    flexShrink: 0,
                  }}
                >
                  Bientôt
                </span>
              </div>
            </div>

            {showEuroInfo && (
              <div
                style={{
                  marginTop: 16,
                  padding: '16px 20px',
                  borderRadius: 16,
                  backgroundColor: 'var(--mist)',
                  border: '1px solid var(--line)',
                  fontSize: '0.84rem',
                  color: 'var(--text-soft)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ color: 'var(--ink)' }}>Zone euro — 20 pays acceptés (EUR)</strong>
                  <button
                    type="button"
                    onClick={() => setShowEuroInfo(false)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--ink)', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Fermer
                  </button>
                </div>
                <p>{EUROZONE_COUNTRIES.join(', ')}.</p>
              </div>
            )}

            <p style={{ marginTop: 28, fontSize: '0.76rem', color: 'var(--text-soft)', maxWidth: 680, lineHeight: 1.5 }}>
              *Les transactions financières sont facilitées par des prestataires de paiement agréés et des établissements
              financiers réglementés dans les pays concernés.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

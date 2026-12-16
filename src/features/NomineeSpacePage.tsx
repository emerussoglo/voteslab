import React, { useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatDateShort, formatNumber, statusLabel } from '../lib/format';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { ShareModal } from '../components/ShareModal';
import { CandidateAvatar, QrCanvas } from '../components/UiHelpers';

interface NomineeEntry {
  id: string;
  name: string;
  number: string;
  nomineeCode: string;
  slug: string;
  photo: string;
  categoryName: string;
  eventSlug: string;
  eventTitle: string;
  eventStatus: string;
  endsAt: string;
  votes: number;
}

export const NomineeSpacePage: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ config, navigate }) => {
  const [query, setQuery] = useState('');
  const [nominees, setNominees] = useState<NomineeEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shareItem, setShareItem] = useState<NomineeEntry | null>(null);

  const lookup = async (val: string) => {
    if (!val.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ nominees: NomineeEntry[] }>('/api/nominee/lookup', {
        method: 'POST',
        body: JSON.stringify({ query: val }),
      });
      setNominees(res.nominees);
    } catch (err) {
      setNominees([]);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="section section-mist" style={{ minHeight: '78vh' }}>
      <div className="container" style={{ maxWidth: 880 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <span className="pill-badge pill-accent" style={{ marginBottom: 12 }}>Espace nominé</span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 3rem)' }}>Retrouvez vos liens et statistiques</h1>
          <p className="text-soft" style={{ marginTop: 10 }}>
            Entrez votre code nominé (ex : <strong>AMA-01</strong> ou <strong>DCW-01</strong>) ou votre numéro de téléphone.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(query);
          }}
          className="vl-card"
          style={{ padding: 24, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 28 }}
        >
          <input
            type="text"
            className="vl-input"
            style={{ flex: '1 1 240px' }}
            placeholder="Code nominé (ex: AMA-01) ou téléphone..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading && <span className="btn-spinner" />}
            Accéder à mon espace
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setQuery('AMA-01');
              lookup('AMA-01');
            }}
          >
            Exemple AMA-01
          </button>
        </form>

        {error && (
          <div className="vl-card" style={{ padding: 20, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {nominees.map((n) => (
            <div key={n.id} className="vl-card" style={{ padding: 26 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                  <div style={{ width: 84, height: 84, borderRadius: 18, overflow: 'hidden', flexShrink: 0 }}>
                    <CandidateAvatar photo={n.photo} name={n.name} size={84} borderRadius="18px" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="pill-badge pill-ink">N°{n.number}</span>
                      <span className="pill-badge pill-neutral">{n.nomineeCode}</span>
                      <span className="pill-badge pill-ok">{statusLabel(n.eventStatus)}</span>
                    </div>
                    <h3>{n.name}</h3>
                    <div className="text-soft" style={{ fontSize: '0.9rem' }}>
                      {n.eventTitle} · {n.categoryName}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
                  <div>
                    <div className="text-soft" style={{ fontSize: '0.8rem' }}>Votes validés</div>
                    <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 800 }}>
                      {formatNumber(n.votes)}
                    </div>
                    <div className="text-soft" style={{ fontSize: '0.78rem' }}>
                      Clôture : {formatDateShort(n.endsAt)}
                    </div>
                  </div>
                  <QrCanvas value={`${typeof window !== 'undefined' ? window.location.origin : ''}/e/${n.eventSlug}/c/${n.slug}`} size={92} />
                </div>
              </div>

              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShareItem(n)}>
                  <Icon name="share" size={16} /> Télécharger ma carte de vote
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/e/${n.eventSlug}/c/${n.slug}`)}
                >
                  Ouvrir ma page publique
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {shareItem && (
        <ShareModal
          title={shareItem.name}
          url={`/e/${shareItem.eventSlug}/c/${shareItem.slug}`}
          candidateInfo={{
            name: shareItem.name,
            number: shareItem.number,
            category: shareItem.categoryName,
            eventTitle: shareItem.eventTitle,
            photo: shareItem.photo,
          }}
          siteName={config.siteName}
          onClose={() => setShareItem(null)}
        />
      )}
    </section>
  );
};

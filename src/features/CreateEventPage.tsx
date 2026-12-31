import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { CountryFlag } from '../components/CountryFlag';
import { Icon } from '../components/Icons';
import type { AppConfig } from '../components/PublicLayout';
import { useDashboardUser } from '../app/dashboard/DashboardUserContext';

const COVER_PRESETS = [
  { label: 'Cérémonie Awards', url: '/src/assets/images/hero_awards_stage_1796410276820.jpg' },
  { label: 'Concert & Musique', url: '/src/assets/images/event_music_awards_1796410277761.jpg' },
  { label: 'Mode & Défilé', url: '/src/assets/images/event_fashion_festival_1796410277112.jpg' },
  { label: 'Tech & Conférence', url: '/src/assets/images/event_tech_summit_1796410278121.jpg' },
];

type StepId = 'info' | 'categories' | 'candidates' | 'vote_rules' | 'tickets' | 'visibility' | 'summary';

export const CreateEventPage: React.FC<{
  config: AppConfig;
  initialType?: 'vote' | 'ticket' | 'both';
  navigate: (path: string) => void;
}> = ({ config, initialType = 'vote', navigate }) => {
  const dashboardUser = useDashboardUser();
  const [stepIdx, setStepIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Informations
  const [type, setType] = useState<'vote' | 'ticket' | 'both'>(initialType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState('BJ');
  const [city, setCity] = useState('Cotonou');
  const [categoryTag, setCategoryTag] = useState(initialType === 'ticket' ? 'Concert & Spectacle' : 'Musique & Awards');
  const [coverImage, setCoverImage] = useState(
    initialType === 'ticket' ? COVER_PRESETS[1].url : COVER_PRESETS[0].url
  );
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10));

  // Vote categories & candidates
  const [categories, setCategories] = useState<{ name: string; description: string }[]>([
    { name: 'Meilleur Artiste', description: 'Prix principal du public' },
  ]);
  const [candidates, setCandidates] = useState<
    { number: string; name: string; bio: string; categoryIndex: number; phone: string }[]
  >([
    { number: '01', name: 'Candidat Exemple', bio: 'Biographie courte', categoryIndex: 0, phone: '' },
  ]);

  // Vote rules
  const [votePrice, setVotePrice] = useState(100);
  const [currency, setCurrency] = useState('XOF');
  const [allowDailyFreeVote, setAllowDailyFreeVote] = useState(true);
  const [maxVotesPerPerson, setMaxVotesPerPerson] = useState(0);

  // Ticketing tiers
  const [ticketTypes, setTicketTypes] = useState<{ name: string; description: string; price: number; stock: number }[]>([
    { name: 'Pass Standard', description: 'Accès général', price: 10000, stock: 200 },
  ]);

  // Visibility settings
  const [settings, setSettings] = useState({
    show_vote_counts: true,
    show_percentages: true,
    ranking_mode: 'full',
    results_timing: 'live',
    show_total_votes: true,
    show_voter_count: true,
    show_countdown: true,
    show_candidate_media: true,
    show_sponsors: true,
    show_live_feed: true,
    show_participation_gauge: true,
    allow_candidate_share: true,
    show_vote_price: true,
    enable_final_results_page: true,
  });

  useEffect(() => {
    setType(initialType);
    setStepIdx(0);
  }, [initialType]);

  useEffect(() => {
    const userCountry = dashboardUser.country || 'BJ';
    setCountry(userCountry);
    const defaultCities: Record<string, string> = {
      BJ: 'Cotonou',
      BF: 'Ouagadougou',
      CI: 'Abidjan',
      CM: 'Douala',
      SN: 'Dakar',
      TG: 'Lomé',
    };
    setCity(defaultCities[userCountry] || '');
    const found = config.countries.find((c) => c.code === userCountry);
    if (found) setCurrency(found.currency);
  }, [config.countries, dashboardUser.country]);

  const steps: { id: StepId; label: string }[] =
    type === 'ticket'
      ? [
          { id: 'info', label: 'Informations' },
          { id: 'tickets', label: 'Billets & Tarifs' },
          { id: 'visibility', label: 'Affichage' },
          { id: 'summary', label: 'Publication' },
        ]
      : type === 'vote'
        ? [
            { id: 'info', label: 'Informations' },
            { id: 'categories', label: 'Catégories' },
            { id: 'candidates', label: 'Candidats' },
            { id: 'vote_rules', label: 'Règles de vote' },
            { id: 'visibility', label: 'Visibilité' },
            { id: 'summary', label: 'Publication' },
          ]
        : [
            { id: 'info', label: 'Informations' },
            { id: 'categories', label: 'Catégories' },
            { id: 'candidates', label: 'Candidats' },
            { id: 'vote_rules', label: 'Règles de vote' },
            { id: 'tickets', label: 'Billetterie' },
            { id: 'visibility', label: 'Visibilité' },
            { id: 'summary', label: 'Publication' },
          ];

  const safeStepIdx = Math.min(stepIdx, steps.length - 1);
  const currentStep = steps[safeStepIdx];

  const handleBack = () => {
    const targetTab = type === 'ticket' ? 'ticketing' : 'votes';
    navigate(`/dashboard?tab=${targetTab}`);
  };

  const handleCreate = async (submitForReview: boolean) => {
    if (!title.trim()) {
      setError('Veuillez saisir un titre avant de continuer.');
      setStepIdx(0);
      return;
    }
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/dashboard/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          country,
          city,
          categoryTag,
          coverImage,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          type,
          categories: type === 'ticket' ? [] : categories,
          candidates: type === 'ticket' ? [] : candidates,
          votePrice,
          currency,
          ticketTypes: type === 'vote' ? [] : ticketTypes,
          settings: {
            ...settings,
            allow_daily_free_vote: allowDailyFreeVote,
            max_votes_per_person: maxVotesPerPerson,
          },
          submitForReview,
        }),
      });
      navigate(`/dashboard?tab=${type === 'ticket' ? 'ticketing' : 'votes'}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const selectedCountry = config.countries.find((c) => c.code === country);

  return (
    <div className="dash-shell" style={{ display: 'block', height: 'auto', minHeight: '100vh', overflow: 'visible' }}>
      {/* Dedicated Full-Page Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid #EAEAEA',
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: '0 auto',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ backgroundColor: '#FFFFFF' }}
              onClick={handleBack}
            >
              ← Retour
            </button>
            <div>
              <div style={{ fontSize: '0.73rem', color: '#6B7280', fontWeight: 600 }}>
                {config.siteName} · Espace Organisateur
              </div>
              <h1 style={{ fontSize: '1.15rem', margin: 0 }}>
                {type === 'ticket'
                  ? 'Créer une billetterie'
                  : type === 'vote'
                    ? 'Créer un vote'
                    : 'Créer un vote & billetterie'}
              </h1>
            </div>
          </div>

          <span className="pill-badge pill-accent" style={{ fontSize: '0.74rem' }}>
            Étape {safeStepIdx + 1} / {steps.length} · {currentStep.label}
          </span>
        </div>
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '24px 16px 64px' }}>
        {/* Stepper Bar */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 14,
            marginBottom: 18,
          }}
        >
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 14px',
                borderRadius: 999,
                border: idx === safeStepIdx ? '1px solid #8A4CF3' : '1px solid #E5E7EB',
                backgroundColor: idx === safeStepIdx ? '#F3ECFE' : idx < safeStepIdx ? '#FFFFFF' : '#FAFAFA',
                color: idx === safeStepIdx ? '#6D2EDB' : '#374151',
                fontSize: '0.8rem',
                fontWeight: idx === safeStepIdx ? 700 : 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  backgroundColor: idx === safeStepIdx ? '#8A4CF3' : idx < safeStepIdx ? '#10B981' : '#E5E7EB',
                  color: idx <= safeStepIdx ? '#FFFFFF' : '#4B5563',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {idx < safeStepIdx ? '✓' : idx + 1}
              </span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        <div className="dash-card" style={{ padding: '24px 22px' }}>
          {error && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                backgroundColor: 'var(--danger-tint)',
                color: 'var(--danger)',
                marginBottom: 18,
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          {currentStep.id === 'info' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Informations générales</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Configurez votre vote, votre billetterie ou votre cagnotte. Choisissez le format, le lieu, la devise et la période.
                </p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => navigate('/dashboard?tab=donations')}>
                Cagnotte / Don : créer une collecte
              </button>

              <div className="vl-field">
                <label className="vl-label">Format de l&apos;opération</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                  {[
                    { id: 'ticket' as const, label: 'Billetterie uniquement', icon: 'ticket' as const },
                    { id: 'vote' as const, label: 'Vote en ligne uniquement', icon: 'trophy' as const },
                    { id: 'both' as const, label: 'Vote + Billetterie', icon: 'sparkles' as const },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setType(opt.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '12px 14px',
                        borderRadius: 14,
                        border: type === opt.id ? '2px solid #8A4CF3' : '1px solid #E5E7EB',
                        backgroundColor: type === opt.id ? '#F3ECFE' : '#FFFFFF',
                        color: type === opt.id ? '#6D2EDB' : 'var(--ink)',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <Icon name={opt.icon} size={17} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="vl-field">
                <label className="vl-label">Titre de l&apos;événement</label>
                <input
                  className="vl-input"
                  placeholder={type === 'ticket' ? 'Ex: Concert Live Cotonou 2026' : 'Ex: Benin Talent Awards 2026'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="vl-field">
                <label className="vl-label">Description</label>
                <textarea
                  className="vl-textarea"
                  rows={4}
                  placeholder="Présentez le programme, les modalités et les informations clés..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div className="vl-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="vl-label">Pays</label>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#8A4CF3' }}>
                      Devise : {currency}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CountryFlag code={country} size={24} />
                    <select
                      className="vl-select"
                      style={{ flex: 1 }}
                      value={country}
                      onChange={(e) => {
                        const code = e.target.value;
                        setCountry(code);
                        const found = config.countries.find((c) => c.code === code);
                        if (found) setCurrency(found.currency);
                      }}
                    >
                      {config.countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="vl-field">
                  <label className="vl-label">Ville</label>
                  <input className="vl-input" value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
                <div className="vl-field">
                  <label className="vl-label">Date de début</label>
                  <input type="date" className="vl-input" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                </div>
                <div className="vl-field">
                  <label className="vl-label">Date de fin</label>
                  <input type="date" className="vl-input" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                </div>
                <div className="vl-field">
                  <label className="vl-label">Thématique</label>
                  <input className="vl-input" value={categoryTag} onChange={(e) => setCategoryTag(e.target.value)} />
                </div>
              </div>

              <div className="vl-field">
                <label className="vl-label">Visuel de couverture</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                  {COVER_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setCoverImage(p.url)}
                      style={{
                        borderRadius: 14,
                        overflow: 'hidden',
                        border: coverImage === p.url ? '2px solid #8A4CF3' : '1px solid #E5E7EB',
                        backgroundColor: '#FFFFFF',
                        padding: 0,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <img
                        src={p.url}
                        alt={p.label}
                        style={{ width: '100%', height: 78, objectFit: 'cover', display: 'block' }}
                      />
                      <div style={{ padding: '7px 10px', fontSize: '0.78rem', fontWeight: 700, color: coverImage === p.url ? '#6D2EDB' : 'var(--ink)' }}>
                        {p.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {currentStep.id === 'categories' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Catégories en compétition</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Organisez vos nominés par catégories (ex: Révélation, Meilleur Artiste...).
                </p>
              </div>
              {categories.map((cat, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  <input
                    className="vl-input"
                    placeholder="Nom de la catégorie"
                    value={cat.name}
                    onChange={(e) => {
                      const next = [...categories];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setCategories(next);
                    }}
                  />
                  <input
                    className="vl-input"
                    placeholder="Description courte"
                    value={cat.description}
                    onChange={(e) => {
                      const next = [...categories];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setCategories(next);
                    }}
                  />
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCategories([...categories, { name: `Catégorie ${categories.length + 1}`, description: '' }])}
                >
                  <Icon name="plus" size={15} /> Ajouter une catégorie
                </button>
              </div>
            </div>
          )}

          {currentStep.id === 'candidates' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Candidats / Nominés</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Ajoutez les candidats de départ (vous pourrez enrichir leurs photos et biographies ensuite).
                </p>
              </div>
              {candidates.map((cand, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '76px 1fr 1fr',
                    gap: 10,
                  }}
                >
                  <input
                    className="vl-input"
                    placeholder="N°"
                    value={cand.number}
                    onChange={(e) => {
                      const next = [...candidates];
                      next[idx] = { ...next[idx], number: e.target.value };
                      setCandidates(next);
                    }}
                  />
                  <input
                    className="vl-input"
                    placeholder="Nom du candidat"
                    value={cand.name}
                    onChange={(e) => {
                      const next = [...candidates];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setCandidates(next);
                    }}
                  />
                  <select
                    className="vl-select"
                    value={cand.categoryIndex}
                    onChange={(e) => {
                      const next = [...candidates];
                      next[idx] = { ...next[idx], categoryIndex: Number(e.target.value) };
                      setCandidates(next);
                    }}
                  >
                    {categories.map((c, cidx) => (
                      <option key={cidx} value={cidx}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setCandidates([
                      ...candidates,
                      { number: String(candidates.length + 1).padStart(2, '0'), name: '', bio: '', categoryIndex: 0, phone: '' },
                    ])
                  }
                >
                  <Icon name="plus" size={15} /> Ajouter un candidat
                </button>
              </div>
            </div>
          )}

          {currentStep.id === 'vote_rules' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Tarification et règles de vote</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Définissez le prix unitaire en {currency} et les limites anti-abus.
                </p>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                <div className="vl-field">
                  <label className="vl-label">Prix par vote ({currency})</label>
                  <input
                    type="number"
                    className="vl-input tabular-nums"
                    value={votePrice}
                    onChange={(e) => setVotePrice(Number(e.target.value) || 0)}
                  />
                </div>
                <div className="vl-field">
                  <label className="vl-label">Limite de votes / personne (0 = illimité)</label>
                  <input
                    type="number"
                    className="vl-input tabular-nums"
                    value={maxVotesPerPerson}
                    onChange={(e) => setMaxVotesPerPerson(Number(e.target.value) || 0)}
                  />
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={allowDailyFreeVote}
                  onChange={(e) => setAllowDailyFreeVote(e.target.checked)}
                />
                <span>Autoriser le vote gratuit quotidien (1 vote / jour / personne)</span>
              </label>
            </div>
          )}

          {currentStep.id === 'tickets' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Catégories de billets ({currency})</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Configurez vos passes, tarifs et quotas de places disponibles.
                </p>
              </div>
              {ticketTypes.map((tt, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 0.8fr', gap: 10 }}>
                  <input
                    className="vl-input"
                    placeholder="Nom du pass (ex: VIP)"
                    value={tt.name}
                    onChange={(e) => {
                      const next = [...ticketTypes];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setTicketTypes(next);
                    }}
                  />
                  <input
                    type="number"
                    className="vl-input tabular-nums"
                    placeholder={`Prix (${currency})`}
                    value={tt.price}
                    onChange={(e) => {
                      const next = [...ticketTypes];
                      next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                      setTicketTypes(next);
                    }}
                  />
                  <input
                    type="number"
                    className="vl-input tabular-nums"
                    placeholder="Stock"
                    value={tt.stock}
                    onChange={(e) => {
                      const next = [...ticketTypes];
                      next[idx] = { ...next[idx], stock: Number(e.target.value) || 1 };
                      setTicketTypes(next);
                    }}
                  />
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setTicketTypes([...ticketTypes, { name: 'Pass VIP', description: '', price: 25000, stock: 50 }])
                  }
                >
                  <Icon name="plus" size={15} /> Ajouter une catégorie de billet
                </button>
              </div>
            </div>
          )}

          {currentStep.id === 'visibility' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Options d&apos;affichage public</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Choisissez les indicateurs visibles sur votre page publique.
                </p>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                {[
                  { key: 'show_vote_counts', label: 'Afficher le nombre de votes' },
                  { key: 'show_percentages', label: 'Afficher les pourcentages' },
                  { key: 'show_total_votes', label: 'Afficher le total des votes' },
                  { key: 'show_voter_count', label: 'Afficher le nombre de votants' },
                  { key: 'show_countdown', label: 'Afficher le compte à rebours' },
                  { key: 'show_live_feed', label: 'Afficher le flux des votes' },
                  { key: 'show_participation_gauge', label: 'Afficher la jauge de participation' },
                  { key: 'allow_candidate_share', label: 'Partage & carte visuelle' },
                ].map((item) => (
                  <label
                    key={item.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      backgroundColor: '#F4F5F7',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean((settings as Record<string, unknown>)[item.key])}
                      onChange={(e) => setSettings((s) => ({ ...s, [item.key]: e.target.checked }))}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {currentStep.id === 'summary' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>Récapitulatif avant lancement</h2>
                <p className="text-soft" style={{ fontSize: '0.84rem' }}>
                  Enregistrez en brouillon pour continuer plus tard ou soumettez pour mise en ligne.
                </p>
              </div>

              <div
                style={{
                  padding: 18,
                  borderRadius: 16,
                  backgroundColor: '#F6F6F4',
                  border: '1px solid #EAEAEA',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CountryFlag code={country} size={20} />
                  <strong style={{ fontSize: '1.05rem' }}>{title || 'Sans titre'}</strong>
                </div>
                <div className="text-soft" style={{ fontSize: '0.86rem' }}>
                  {city}, {selectedCountry?.name || country} · Devise : <strong>{currency}</strong>
                </div>
                <div className="text-soft" style={{ fontSize: '0.84rem' }}>
                  {type === 'ticket'
                    ? `${ticketTypes.length} type(s) de billet configuré(s)`
                    : `${categories.length} catégorie(s) · ${candidates.length} candidat(s) · ${votePrice} ${currency} / vote`}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="btn btn-secondary" disabled={loading} onClick={() => handleCreate(false)}>
                  Enregistrer en brouillon
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={loading || !title.trim()}
                  onClick={() => handleCreate(true)}
                >
                  {loading && <span className="btn-spinner" />}
                  Soumettre pour publication
                </button>
              </div>
            </div>
          )}

          {/* Footer Stepper Buttons */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 26,
              paddingTop: 16,
              borderTop: '1px solid #EAEAEA',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={safeStepIdx === 0}
              onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
            >
              Précédent
            </button>
            {safeStepIdx < steps.length - 1 && (
              <button
                type="button"
                className="btn btn-dark"
                onClick={() => setStepIdx((s) => Math.min(steps.length - 1, s + 1))}
              >
                Suivant
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

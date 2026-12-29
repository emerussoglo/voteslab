import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../../../lib/api';
import { uploadPublicImage } from '../../../lib/upload';
import { CountryFlag } from '../../../components/CountryFlag';
import { Icon } from '../../../components/Icons';
import type { AppConfig } from '../../../components/PublicLayout';
import { CommissionSimulator } from '../../../components/CommissionSimulator';
import { VOTE_COMMISSION_PERCENT, TICKET_COMMISSION_PERCENT, DONATION_COMMISSION_PERCENT } from '../../../../lib/constants';

export const EVENT_CATEGORIES = [
  'Conférence',
  'Concert',
  'Festival',
  'Gala & Awards',
  'Sport',
  'Atelier & Formation',
  'Autre',
];

const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) =>
  message ? (
    <p id={id} role="alert" style={{ color: 'var(--danger)', fontSize: '0.77rem', fontWeight: 600, marginTop: 4 }}>
      {message}
    </p>
  ) : null;

export function toDatetimeLocal(iso?: string | null, fallbackOffsetDays = 0): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + fallbackOffsetDays * 86400_000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const ImageDropzone: React.FC<{
  label: string;
  helper?: string;
  value: string;
  onChange: (next: string) => void;
  onPendingChange?: (pending: boolean) => void;
  validationError?: string;
  aspectHeight?: number;
}> = ({ label, helper = 'JPG, PNG ou WebP, 4 Mo maximum', value, onChange, onPendingChange, validationError, aspectHeight = 190 }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadErr, setUploadErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handleFile = (file?: File | null) => {
    if (!file) return;
    setUploadErr('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadErr('Format non accepté. Choisissez une image JPEG, PNG ou WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setUploadErr('L’image dépasse la taille maximale de 4 Mo.');
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    setPendingFile(file);
    onPendingChange?.(true);
    onChange('');
  };

  const sendFile = async () => {
    if (!pendingFile) return;
    setUploadErr('');
    setBusy(true);
    onPendingChange?.(true);
    try {
      const { url } = await uploadPublicImage(pendingFile);
      if (!url) throw new Error('Le serveur n’a pas renvoyé l’URL publique de l’image.');
      onChange(url);
      setPendingFile(null);
      setPreviewUrl('');
      onPendingChange?.(false);
    } catch (err) {
      setUploadErr((err as Error).message);
    } finally {
      setBusy(false);
      onPendingChange?.(false);
    }
  };

  const hasPreview = Boolean(previewUrl || (value && !value.startsWith('svg:')));

  return (
    <div className="vl-field">
      <label className="vl-label">{label}</label>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {hasPreview ? (
        <div className="dash-dropzone-preview" style={{ height: aspectHeight }}>
          <img
            src={previewUrl || value}
            alt={label}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div className="dash-dropzone-actions">
            {pendingFile ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={sendFile}
                disabled={busy}
              >
                {busy ? 'Envoi vers R2...' : 'Envoyer cette image'}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ backgroundColor: 'rgba(255,255,255,0.95)', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}
                onClick={() => fileRef.current?.click()}
                disabled={busy}
              >
                Remplacer
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ backgroundColor: 'rgba(10,12,16,0.88)', color: '#FFFFFF', borderColor: 'transparent' }}
              onClick={() => {
                setPendingFile(null);
                setPreviewUrl('');
                onPendingChange?.(false);
                onChange('');
              }}
            >
              Retirer
            </button>
          </div>
        </div>
      ) : (
        <div
          className="dash-dropzone"
          role="button"
          tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileRef.current?.click();
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <span className="dash-upload-icon" style={{ backgroundColor: '#F4F5F7', color: '#4B5563' }}>
            <Icon name="image" size={18} />
          </span>
          <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--ink)' }}>
            {pendingFile ? 'Image prête à être envoyée' : 'Choisir une image'}
          </div>
          <div style={{ fontSize: '0.73rem', color: '#6B7280' }}>{helper}</div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ backgroundColor: '#FFFFFF' }}
            onClick={(e) => {
              e.stopPropagation();
              fileRef.current?.click();
            }}
          >
            Parcourir
          </button>
        </div>
      )}

      {uploadErr && (
        <div style={{ fontSize: '0.77rem', color: 'var(--danger)', fontWeight: 600, marginTop: 4 }}>{uploadErr}</div>
      )}
      <FieldError
        id={`${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-validation-error`}
        message={validationError}
      />

    </div>
  );
};

/* ================= VOTE CREATE / EDIT FULL PAGE ================= */
export interface VoteFormInitial {
  id?: string;
  title?: string;
  rules_text?: string;
  starts_at?: string;
  ends_at?: string;
  vote_mode?: 'free' | 'paid' | 'mixed';
  vote_price?: number;
  country?: string;
  currency?: string;
  cover_image?: string;
  logo_image?: string;
  hideRanking?: boolean;
}

export const VoteFormPage: React.FC<{
  mode: 'create' | 'edit';
  config: AppConfig;
  defaultCountry?: string;
  initial?: VoteFormInitial;
  onCancel: () => void;
  onSaved: (saved: { id: string; slug: string }) => void;
}> = ({ mode, config, defaultCountry = 'CI', initial, onCancel, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [rulesText, setRulesText] = useState(initial?.rules_text || '');
  const [startsAt, setStartsAt] = useState(() => toDatetimeLocal(initial?.starts_at, 0));
  const [endsAt, setEndsAt] = useState(() => toDatetimeLocal(initial?.ends_at, 14));
  const [voteMode, setVoteMode] = useState<'free' | 'paid' | 'mixed'>(initial?.vote_mode || 'mixed');
  const [country, setCountry] = useState(initial?.country || defaultCountry);
  const [currency, setCurrency] = useState(
    initial?.currency || config.countries.find((c) => c.code === (initial?.country || defaultCountry))?.currency || 'XOF'
  );
  const [votePrice, setVotePrice] = useState<string>(String(initial?.vote_price ?? 100));
  const [hideRanking, setHideRanking] = useState(Boolean(initial?.hideRanking));
  const [coverImage, setCoverImage] = useState(initial?.cover_image || '');
  const [logoImage, setLogoImage] = useState(initial?.logo_image || '');
  const [coverUploading, setCoverUploading] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = 'Le titre du vote est obligatoire.';
    if (!coverImage) errors.coverImage = 'La couverture doit être envoyée vers R2 avant la création.';
    if (coverUploading) errors.coverImage = 'Attendez la fin de l’envoi de la couverture, puis réessayez.';
    if (logoUploading) errors.logoImage = 'Attendez la fin de l’envoi du logo, puis réessayez.';
    const startMs = new Date(startsAt).getTime();
    const endMs = new Date(endsAt).getTime();
    if (!startsAt || Number.isNaN(startMs)) errors.startsAt = 'Saisissez une date de début valide.';
    if (!endsAt || Number.isNaN(endMs)) errors.endsAt = 'Saisissez une date de clôture valide.';
    else if (!Number.isNaN(startMs) && endMs <= startMs) errors.endsAt = 'La clôture doit être postérieure à l’ouverture.';
    const parsedPrice = Number(votePrice);
    if (voteMode !== 'free' && (!Number.isInteger(parsedPrice) || parsedPrice < 50)) {
      errors.votePrice = 'Le prix d’un vote payant doit être un nombre entier d’au moins 50.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError('Corrigez les champs signalés avant de créer le vote.');
      return;
    }
    const numericPrice = voteMode === 'free' ? 0 : parsedPrice;

    setLoading(true);
    try {
      const payload = {
        type: 'vote',
        title: title.trim(),
        rulesText: rulesText.trim(),
        description: rulesText.trim() || `Concours de vote en ligne — ${title.trim()}`,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        voteMode,
        votePrice: numericPrice,
        country,
        currency,
        hideRanking,
        coverImage,
        logoImage,
      };

      if (mode === 'edit' && initial?.id) {
        const res = await apiFetch<{ ok: boolean; slug: string }>(`/api/dashboard/events/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved({ id: initial.id, slug: res.slug });
      } else {
        const res = await apiFetch<{ id: string; slug: string }>('/api/dashboard/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSaved({ id: res.id, slug: res.slug });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="dash-animate-in">
      <button type="button" className="dash-back-link" onClick={onCancel}>
        ← {mode === 'edit' ? 'Retour au vote' : 'Votes'}
      </button>

      <div style={{ marginBottom: 20 }}>
        <h1>{mode === 'edit' ? 'Modifier le vote' : 'Nouveau vote'}</h1>
        <p className="text-soft" style={{ fontSize: '0.84rem', marginTop: 4 }}>
          {mode === 'edit'
            ? 'Mettez à jour le règlement, les dates, la tarification ou la couverture.'
            : 'Créez votre concours ou récompense et ajoutez vos candidats juste après.'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          style={{
            padding: '11px 15px',
            borderRadius: 14,
            backgroundColor: 'var(--danger-tint)',
            color: 'var(--danger)',
            fontSize: '0.84rem',
            fontWeight: 600,
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      <div className="dash-create-grid">
        {/* Left Card — Informations */}
        <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3>Informations</h3>

          <div className="vl-field">
            <label className="vl-label" htmlFor="vl-vote-title">Titre du vote</label>
            <input
              id="vl-vote-title"
              required
              className="vl-input"
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'vl-vote-title-error' : undefined}
              placeholder="Ex. : Miss Tech 2026 — Prix du public"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearFieldError('title');
                setError('');
              }}
            />
            <FieldError id="vl-vote-title-error" message={fieldErrors.title} />
          </div>

          <div className="vl-field">
            <label className="vl-label" htmlFor="vl-vote-rules">
              Règlement <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
            </label>
            <textarea
              id="vl-vote-rules"
              className="vl-textarea"
              rows={3}
              placeholder="Critères de vote, mode de départage..."
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-vote-start">Ouverture des votes</label>
              <input
                id="vl-vote-start"
                type="datetime-local"
                required
                className="vl-input"
                aria-invalid={Boolean(fieldErrors.startsAt)}
                aria-describedby={fieldErrors.startsAt ? 'vl-vote-start-error' : undefined}
                value={startsAt}
                onChange={(e) => {
                  setStartsAt(e.target.value);
                  clearFieldError('startsAt');
                  setError('');
                }}
              />
              <FieldError id="vl-vote-start-error" message={fieldErrors.startsAt} />
            </div>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-vote-end">Clôture des votes</label>
              <input
                id="vl-vote-end"
                type="datetime-local"
                required
                className="vl-input"
                aria-invalid={Boolean(fieldErrors.endsAt)}
                aria-describedby={fieldErrors.endsAt ? 'vl-vote-end-error' : undefined}
                value={endsAt}
                onChange={(e) => {
                  setEndsAt(e.target.value);
                  clearFieldError('endsAt');
                  setError('');
                }}
              />
              <FieldError id="vl-vote-end-error" message={fieldErrors.endsAt} />
            </div>
          </div>

          <div className="vl-field">
            <label className="vl-label">Mode de vote</label>
            <div className="dash-segmented" role="radiogroup" aria-label="Mode de vote">
              {[
                { id: 'free' as const, label: 'Gratuit' },
                { id: 'paid' as const, label: 'Payant' },
                { id: 'mixed' as const, label: 'Mixte' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={voteMode === m.id}
                  className={`dash-seg-btn ${voteMode === m.id ? 'is-active' : ''}`}
                  onClick={() => setVoteMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 4 }}>
              {voteMode === 'free'
                ? '1 vote gratuit par jour et par votant, sans paiement requis.'
                : voteMode === 'paid'
                  ? 'Les participants achètent leurs votes par Mobile Money ou carte.'
                  : 'Chaque votant choisit librement entre 1 vote gratuit quotidien ou des packs payants.'}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-vote-country">Pays &amp; devise</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CountryFlag code={country} size={22} />
                <select
                  id="vl-vote-country"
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

            {voteMode !== 'free' && (
              <div className="vl-field">
                <label className="vl-label" htmlFor="vl-vote-price">
                  Prix d&apos;un vote ({currency})
                </label>
                <input
                  id="vl-vote-price"
                  type="number"
                  min={50}
                  required
                  className="vl-input tabular-nums"
                  aria-invalid={Boolean(fieldErrors.votePrice)}
                  aria-describedby={fieldErrors.votePrice ? 'vl-vote-price-error' : undefined}
                  value={votePrice}
                  onChange={(e) => {
                    setVotePrice(e.target.value);
                    clearFieldError('votePrice');
                    setError('');
                  }}
                />
                <FieldError id="vl-vote-price-error" message={fieldErrors.votePrice} />
              </div>
            )}
          </div>

          <div className="switch-row" style={{ paddingTop: 12, borderTop: '1px solid #EAEAEA' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Masquer le classement avant la clôture</div>
              <div className="text-soft" style={{ fontSize: '0.76rem' }}>
                Les résultats resteront cachés jusqu&apos;à la fin des votes.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hideRanking}
              className={`switch-toggle ${hideRanking ? 'is-on' : ''}`}
              onClick={() => setHideRanking((v) => !v)}
            >
              <span className="switch-thumb" />
            </button>
          </div>
        </div>

        {/* Right Column — Visuel & Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3>Visuel</h3>
            <ImageDropzone
              label="Couverture"
              helper="JPG, PNG ou WebP, 4 Mo maximum · Format paysage recommandé"
              value={coverImage}
              onChange={setCoverImage}
              onPendingChange={setCoverUploading}
              validationError={fieldErrors.coverImage}
              aspectHeight={190}
            />
            <ImageDropzone
              label="Logo de l’événement (facultatif)"
              helper="JPG, PNG ou WebP, 4 Mo maximum"
              value={logoImage}
              onChange={setLogoImage}
              onPendingChange={setLogoUploading}
              validationError={fieldErrors.logoImage}
              aspectHeight={120}
            />
          </div>

          <div className="dash-card">
            <h3>Estimer mes revenus</h3>
            <CommissionSimulator compact initialTab="vote" rates={{ vote: VOTE_COMMISSION_PERCENT, ticket: TICKET_COMMISSION_PERCENT, donation: DONATION_COMMISSION_PERCENT }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" style={{ backgroundColor: '#FFFFFF' }} onClick={onCancel}>
              Annuler
            </button>
            <button type="submit" className="btn btn-dark" disabled={loading}>
              {loading && <span className="btn-spinner" />}
              {loading ? 'Enregistrement...' : mode === 'edit' ? 'Enregistrer les modifications' : 'Créer le vote'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

/* ================= BILLETTERIE CREATE / EDIT FULL PAGE ================= */
export interface TicketEventFormInitial {
  id?: string;
  title?: string;
  description?: string;
  category_tag?: string;
  visibility?: 'public' | 'unlisted';
  starts_at?: string;
  ends_at?: string;
  cover_image?: string;
  logo_image?: string;
  venue?: string;
  address?: string;
  city?: string;
  country?: string;
  currency?: string;
  badgeEnabled?: boolean;
}

export const TicketEventFormPage: React.FC<{
  mode: 'create' | 'edit';
  config: AppConfig;
  defaultCountry?: string;
  initial?: TicketEventFormInitial;
  onCancel: () => void;
  onSaved: (saved: { id: string; slug: string }) => void;
}> = ({ mode, config, defaultCountry = 'BJ', initial, onCancel, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [categoryTag, setCategoryTag] = useState(initial?.category_tag || 'Conférence');
  const [visibility, setVisibility] = useState<'public' | 'unlisted'>(initial?.visibility || 'public');
  const [startsAt, setStartsAt] = useState(() => toDatetimeLocal(initial?.starts_at, 1));
  const [endsAt, setEndsAt] = useState(() => toDatetimeLocal(initial?.ends_at, 2));
  const [coverImage, setCoverImage] = useState(initial?.cover_image || '');
  const [logoImage, setLogoImage] = useState(initial?.logo_image || '');
  const [coverUploading, setCoverUploading] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [venue, setVenue] = useState(initial?.venue || '');
  const [address, setAddress] = useState(initial?.address || '');
  const [city, setCity] = useState(initial?.city || '');
  const [country, setCountry] = useState(initial?.country || defaultCountry);
  const [currency, setCurrency] = useState(
    initial?.currency || config.countries.find((c) => c.code === (initial?.country || defaultCountry))?.currency || 'XOF'
  );
  const [badgeEnabled, setBadgeEnabled] = useState(initial?.badgeEnabled ?? true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = 'Le titre de l’événement est obligatoire.';
    if (!coverImage) errors.coverImage = 'La couverture doit être envoyée vers R2 avant la création.';
    if (coverUploading) errors.coverImage = 'Attendez la fin de l’envoi de la couverture, puis réessayez.';
    if (logoUploading) errors.logoImage = 'Attendez la fin de l’envoi du logo, puis réessayez.';
    const startMs = new Date(startsAt).getTime();
    const endMs = new Date(endsAt).getTime();
    if (!startsAt || Number.isNaN(startMs)) errors.startsAt = 'Saisissez une date de début valide.';
    if (!endsAt || Number.isNaN(endMs)) errors.endsAt = 'Saisissez une date de fin valide.';
    else if (!Number.isNaN(startMs) && endMs <= startMs) errors.endsAt = 'La fin doit être postérieure au début.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError('Corrigez les champs signalés avant de créer la billetterie.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        type: 'ticket',
        title: title.trim(),
        description: description.trim(),
        categoryTag,
        visibility,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        coverImage,
        logoImage,
        venue: venue.trim(),
        address: address.trim(),
        city: city.trim(),
        country,
        currency,
        badgeEnabled,
      };

      if (mode === 'edit' && initial?.id) {
        const res = await apiFetch<{ ok: boolean; slug: string }>(`/api/dashboard/events/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved({ id: initial.id, slug: res.slug });
      } else {
        const res = await apiFetch<{ id: string; slug: string }>('/api/dashboard/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSaved({ id: res.id, slug: res.slug });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="dash-animate-in">
      <button type="button" className="dash-back-link" onClick={onCancel}>
        ← {mode === 'edit' ? 'Retour à l’événement' : 'Mes événements'}
      </button>

      <div style={{ marginBottom: 20 }}>
        <h1>{mode === 'edit' ? 'Modifier l’événement' : 'Nouvel événement'}</h1>
        <p className="text-soft" style={{ fontSize: '0.84rem', marginTop: 4 }}>
          {mode === 'edit'
            ? 'Modifiez les détails de votre événement, son visuel ou le lieu.'
            : 'Renseignez les informations principales pour ouvrir votre billetterie.'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          style={{
            padding: '11px 15px',
            borderRadius: 14,
            backgroundColor: 'var(--danger-tint)',
            color: 'var(--danger)',
            fontSize: '0.84rem',
            fontWeight: 600,
            marginBottom: 16,
          }}
        >
          {error}
        </div>
      )}

      <div className="dash-create-grid">
        {/* Left Card — Informations */}
        <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3>Informations</h3>

          <div className="vl-field">
            <label className="vl-label" htmlFor="vl-ev-title">Titre de l&apos;événement</label>
            <input
              id="vl-ev-title"
              required
              className="vl-input"
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'vl-ticket-title-error' : undefined}
              placeholder="Ex. : Nuit du Design 2026"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearFieldError('title');
                setError('');
              }}
            />
            <FieldError id="vl-ticket-title-error" message={fieldErrors.title} />
          </div>

          <div className="vl-field">
            <label className="vl-label" htmlFor="vl-ev-desc">
              Description <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
            </label>
            <textarea
              id="vl-ev-desc"
              className="vl-textarea"
              rows={4}
              placeholder="De quoi parle l'événement ? Qui intervient, que comprend l'entrée..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-ev-cat">
                Catégorie <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
              </label>
              <select
                id="vl-ev-cat"
                className="vl-select"
                value={categoryTag}
                onChange={(e) => setCategoryTag(e.target.value)}
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="vl-field">
              <label className="vl-label">Visibilité</label>
              <div className="dash-segmented" role="radiogroup" aria-label="Visibilité">
                <button
                  type="button"
                  role="radio"
                  aria-checked={visibility === 'public'}
                  className={`dash-seg-btn ${visibility === 'public' ? 'is-active' : ''}`}
                  onClick={() => setVisibility('public')}
                >
                  Public
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={visibility === 'unlisted'}
                  className={`dash-seg-btn ${visibility === 'unlisted' ? 'is-active' : ''}`}
                  onClick={() => setVisibility('unlisted')}
                >
                  Non répertorié
                </button>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#6B7280', marginTop: 4 }}>
                {visibility === 'public'
                  ? 'Visible dans la billetterie et les recherches.'
                  : 'Masqué du catalogue public ; accessible via lien direct.'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-ev-start">Début</label>
              <input
                id="vl-ev-start"
                type="datetime-local"
                required
                className="vl-input"
                aria-invalid={Boolean(fieldErrors.startsAt)}
                aria-describedby={fieldErrors.startsAt ? 'vl-ticket-start-error' : undefined}
                value={startsAt}
                onChange={(e) => {
                  setStartsAt(e.target.value);
                  clearFieldError('startsAt');
                  setError('');
                }}
              />
              <FieldError id="vl-ticket-start-error" message={fieldErrors.startsAt} />
            </div>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-ev-end">Fin</label>
              <input
                id="vl-ev-end"
                type="datetime-local"
                required
                className="vl-input"
                aria-invalid={Boolean(fieldErrors.endsAt)}
                aria-describedby={fieldErrors.endsAt ? 'vl-ticket-end-error' : undefined}
                value={endsAt}
                onChange={(e) => {
                  setEndsAt(e.target.value);
                  clearFieldError('endsAt');
                  setError('');
                }}
              />
              <FieldError id="vl-ticket-end-error" message={fieldErrors.endsAt} />
            </div>

            <label className="dash-card" style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={badgeEnabled}
                onChange={(event) => setBadgeEnabled(event.target.checked)}
                style={{ marginTop: 4 }}
              />
              <span>
                <strong>Activer le badge « J’y serai »</strong>
                <span className="text-soft" style={{ display: 'block', fontSize: '0.82rem', marginTop: 4 }}>
                  Les visiteurs pourront créer et télécharger un badge personnalisé depuis la billetterie.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Right Column — Visuel & Lieu */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3>Visuel</h3>
            <ImageDropzone
              label="Couverture"
              helper="JPG, PNG ou WebP, 4 Mo maximum · Format paysage recommandé"
              value={coverImage}
              onChange={setCoverImage}
              onPendingChange={setCoverUploading}
              validationError={fieldErrors.coverImage}
              aspectHeight={164}
            />
            <ImageDropzone
              label="Logo de l’événement (facultatif)"
              helper="JPG, PNG ou WebP, 4 Mo maximum"
              value={logoImage}
              onChange={setLogoImage}
              onPendingChange={setLogoUploading}
              validationError={fieldErrors.logoImage}
              aspectHeight={120}
            />
          </div>

          <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <h3>Lieu</h3>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-ev-venue">
                Salle ou lieu <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
              </label>
              <input
                id="vl-ev-venue"
                className="vl-input"
                placeholder="Ex. : Palais des Congrès"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>

            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-ev-addr">
                Adresse <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
              </label>
              <input
                id="vl-ev-addr"
                className="vl-input"
                placeholder="Rue, quartier..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="vl-field">
                <label className="vl-label" htmlFor="vl-ev-city">
                  Ville <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
                </label>
                <input
                  id="vl-ev-city"
                  className="vl-input"
                  placeholder="Cotonou, Abidjan..."
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>

              <div className="vl-field">
                <label className="vl-label" htmlFor="vl-ev-country">Pays</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CountryFlag code={country} size={20} />
                  <select
                    id="vl-ev-country"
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
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="dash-card">
            <h3>Estimer mes revenus</h3>
            <CommissionSimulator compact initialTab="ticket" rates={{ vote: VOTE_COMMISSION_PERCENT, ticket: TICKET_COMMISSION_PERCENT, donation: DONATION_COMMISSION_PERCENT }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" style={{ backgroundColor: '#FFFFFF' }} onClick={onCancel}>
              Annuler
            </button>
            <button type="submit" className="btn btn-dark" disabled={loading}>
              {loading && <span className="btn-spinner" />}
              {loading ? 'Enregistrement...' : mode === 'edit' ? 'Enregistrer' : '+ Créer l’événement'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

/* ================= MODAL CANDIDAT ================= */
export interface CandidateModalData {
  id?: string;
  name?: string;
  number?: string;
  bio?: string;
  photo?: string;
  category_id?: string;
}

export const CandidateFormModal: React.FC<{
  eventId: string;
  categories: { id: string; name: string }[];
  defaultNumber?: string;
  initial?: CandidateModalData | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ eventId, categories, defaultNumber = '1', initial, onClose, onSaved }) => {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const isEdit = Boolean(initial?.id);
  const [name, setName] = useState(initial?.name || '');
  const [number, setNumber] = useState(initial?.number || defaultNumber);
  const [bio, setBio] = useState(initial?.bio || '');
  const [photo, setPhoto] = useState(initial?.photo && !initial.photo.startsWith('svg:') ? initial.photo : '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [categoryId, setCategoryId] = useState(initial?.category_id || categories[0]?.id || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photoUploading) {
      setError('Attendez la fin de l’envoi de la photo avant d’enregistrer.');
      return;
    }
    if (!name.trim()) {
      setError('Le nom du candidat est requis.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (isEdit && initial?.id) {
        await apiFetch(`/api/dashboard/candidates/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: name.trim(),
            number: number.trim(),
            bio: bio.trim(),
            photo,
            categoryId,
          }),
        });
      } else {
        await apiFetch(`/api/dashboard/events/${eventId}/candidates`, {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            number: number.trim(),
            bio: bio.trim(),
            photo,
            categoryId,
          }),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return portalRoot ? createPortal(
    <div className="dash-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="dash-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h2 style={{ fontSize: '1.15rem' }}>{isEdit ? 'Modifier le candidat' : 'Nouveau candidat'}</h2>
          <button type="button" className="dash-circle-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={16} />
          </button>
        </div>

        {error && (
          <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.82rem', marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
            <div className="vl-field">
              <label className="vl-label">Nom</label>
              <input
                required
                className="vl-input"
                placeholder="Ex. : Aminata Diallo"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="vl-field">
              <label className="vl-label">Numéro</label>
              <input
                className="vl-input tabular-nums"
                placeholder="1"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
              />
            </div>
          </div>

          {categories.length > 1 && (
            <div className="vl-field">
              <label className="vl-label">Catégorie</label>
              <select className="vl-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="vl-field">
            <label className="vl-label">
              Présentation <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
            </label>
            <textarea
              className="vl-textarea"
              rows={3}
              placeholder="Parcours, message aux votants..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <ImageDropzone
            label="Photo (facultatif)"
            helper="JPG, PNG ou WebP, 4 Mo maximum"
            value={photo}
            onChange={setPhoto}
            onPendingChange={setPhotoUploading}
            aspectHeight={176}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" style={{ backgroundColor: '#FFFFFF' }} onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-dark" disabled={loading || photoUploading}>
              {loading && <span className="btn-spinner" />}
              {isEdit ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    portalRoot,
  ) : null;
};

/* ================= MODAL TYPE DE BILLET ================= */
export interface TicketTypeModalData {
  id?: string;
  name?: string;
  description?: string;
  price?: number;
  stock?: number;
  max_per_order?: number;
  sales_start?: string;
  sales_end?: string;
}

export const TicketTypeModal: React.FC<{
  eventId: string;
  currency: string;
  initial?: TicketTypeModalData | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ eventId, currency, initial, onClose, onSaved }) => {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const isEdit = Boolean(initial?.id);
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [price, setPrice] = useState<string>(String(initial?.price ?? 0));
  const [stock, setStock] = useState<string>(String(initial?.stock ?? 100));
  const [maxPerOrder, setMaxPerOrder] = useState<string>(String(initial?.max_per_order ?? 10));
  const [salesStart, setSalesStart] = useState(initial?.sales_start ? toDatetimeLocal(initial.sales_start) : '');
  const [salesEnd, setSalesEnd] = useState(initial?.sales_end ? toDatetimeLocal(initial.sales_end) : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Veuillez saisir le nom du billet.');
      return;
    }
    const numPrice = Math.max(0, Math.floor(Number(price || 0)));
    if (numPrice > 0 && numPrice < 100) {
      setError('Un billet payant coûte au moins 100 FCFA (ou saisissez 0 pour un billet gratuit).');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        price: numPrice,
        stock: Math.max(1, Math.floor(Number(stock || 1))),
        maxPerOrder: Math.max(1, Math.floor(Number(maxPerOrder || 10))),
        salesStart: salesStart ? new Date(salesStart).toISOString() : undefined,
        salesEnd: salesEnd ? new Date(salesEnd).toISOString() : undefined,
      };
      if (isEdit && initial?.id) {
        await apiFetch(`/api/dashboard/ticket-types/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`/api/dashboard/events/${eventId}/ticket-types`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return portalRoot ? createPortal(
    <div className="dash-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="dash-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h2 style={{ fontSize: '1.15rem' }}>{isEdit ? 'Modifier le type de billet' : 'Nouveau type de billet'}</h2>
          <button type="button" className="dash-circle-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={16} />
          </button>
        </div>

        {error && (
          <div style={{ padding: '10px 12px', borderRadius: 10, backgroundColor: 'var(--danger-tint)', color: 'var(--danger)', fontSize: '0.82rem', marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="vl-field">
            <label className="vl-label">Nom</label>
            <input
              required
              className="vl-input"
              placeholder="Ex. : Early bird, Standard, VIP..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="vl-field">
            <label className="vl-label">
              Description <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
            </label>
            <textarea
              className="vl-textarea"
              rows={3}
              placeholder="Avantages inclus avec ce billet..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label">Prix ({currency})</label>
              <input
                type="number"
                min={0}
                required
                className="vl-input tabular-nums"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <span style={{ fontSize: '0.71rem', color: '#6B7280' }}>
                0 = gratuit · 100 minimum si payant
              </span>
            </div>
            <div className="vl-field">
              <label className="vl-label">Quantité</label>
              <input
                type="number"
                min={1}
                required
                className="vl-input tabular-nums"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            </div>
          </div>

          <div className="vl-field">
            <label className="vl-label">Maximum par commande</label>
            <input
              type="number"
              min={1}
              max={100}
              required
              className="vl-input tabular-nums"
              value={maxPerOrder}
              onChange={(e) => setMaxPerOrder(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="vl-field">
              <label className="vl-label">
                Début des ventes <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
              </label>
              <input
                type="datetime-local"
                className="vl-input"
                value={salesStart}
                onChange={(e) => setSalesStart(e.target.value)}
              />
            </div>
            <div className="vl-field">
              <label className="vl-label">
                Fin des ventes <span style={{ color: '#6B7280', fontWeight: 400 }}>(facultatif)</span>
              </label>
              <input
                type="datetime-local"
                className="vl-input"
                value={salesEnd}
                onChange={(e) => setSalesEnd(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" style={{ backgroundColor: '#FFFFFF' }} onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="btn btn-dark" disabled={loading}>
              {loading && <span className="btn-spinner" />}
              {isEdit ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    portalRoot,
  ) : null;
};

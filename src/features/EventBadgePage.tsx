'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { AppConfig } from '../components/PublicLayout';
import { PegtopLoader } from '../components/PegtopLoader';
import { apiFetch, ApiError } from '../lib/api';
import type { EventDetailPayload } from './EventDetailPage';

type EventBadgePageProps = {
  slug: string;
  config: AppConfig;
  navigate: (path: string) => void;
};

const BADGE_WIDTH = 1080;
const BADGE_HEIGHT = 1350;
const PHOTO_SIZE = 480;
const PHOTO_CENTER_X = BADGE_WIDTH / 2;
const PHOTO_CENTER_Y = 680;

const formatEventDate = (startsAt: string, endsAt: string) => {
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  if (!start && !end) return '';
  const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (start && end && start.toDateString() !== end.toDateString()) {
    const startDay = start.toLocaleDateString('fr-FR', { day: 'numeric' });
    const endDay = end.toLocaleDateString('fr-FR', { day: 'numeric' });
    const startMonth = start.toLocaleDateString('fr-FR', { month: 'long' });
    const endMonth = end.toLocaleDateString('fr-FR', { month: 'long' });
    const year = end.getFullYear();
    return startMonth === endMonth
      ? `${startDay} – ${endDay} ${endMonth} ${year}`
      : `${startDay} ${startMonth} – ${endDay} ${endMonth} ${year}`;
  }
  const date = start || end;
  return date ? dateFormatter.format(date) : '';
};

const loadImage = (src: string, allowCrossOrigin = false) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => {
    if (image.naturalWidth && image.naturalHeight) resolve(image);
    else reject(new Error('Image invalide.'));
  };
  image.onerror = () => reject(new Error('Impossible de charger cette image.'));
  if (allowCrossOrigin && /^https?:\/\//i.test(src)) image.crossOrigin = 'anonymous';
  image.src = src;
});

const waitForImage = (image: HTMLImageElement) => new Promise<HTMLImageElement>((resolve, reject) => {
  if (image.complete) {
    if (image.naturalWidth && image.naturalHeight) resolve(image);
    else reject(new Error('Image invalide.'));
    return;
  }
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Impossible de charger cette image.'));
});

const wrapText = (context: CanvasRenderingContext2D, text: string, maxWidth: number) => {
  const lines: string[] = [];
  let line = '';
  text.split(/\s+/).filter(Boolean).forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines;
};

const renderBadge = (
  context: CanvasRenderingContext2D,
  event: EventDetailPayload['event'],
  cover: HTMLImageElement | null,
  photo: HTMLImageElement | null,
  attendeeName: string,
  zoom: number,
  offset: { x: number; y: number },
) => {
  context.clearRect(0, 0, BADGE_WIDTH, BADGE_HEIGHT);
  context.fillStyle = '#28205c';
  context.fillRect(0, 0, BADGE_WIDTH, BADGE_HEIGHT);

  if (cover) {
    const scale = Math.max(BADGE_WIDTH / cover.naturalWidth, BADGE_HEIGHT / cover.naturalHeight);
    const width = cover.naturalWidth * scale;
    const height = cover.naturalHeight * scale;
    context.drawImage(cover, (BADGE_WIDTH - width) / 2, (BADGE_HEIGHT - height) / 2, width, height);
  }

  context.fillStyle = 'rgba(20, 16, 54, 0.36)';
  context.fillRect(0, 0, BADGE_WIDTH, BADGE_HEIGHT);

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.shadowColor = 'rgba(20, 16, 54, 0.5)';
  context.shadowBlur = 14;

  let titleFontSize = 48;
  let titleLines: string[];
  do {
    context.font = `800 ${titleFontSize}px "Bricolage Grotesque", sans-serif`;
    titleLines = wrapText(context, event.title, 920);
    if (titleLines.length <= 2 || titleFontSize <= 32) break;
    titleFontSize -= 2;
  } while (titleFontSize > 0);

  if (titleLines.length > 2) {
    titleLines = titleLines.slice(0, 2);
    let lastLine = titleLines[1];
    while (lastLine && context.measureText(`${lastLine}…`).width > 920) lastLine = lastLine.slice(0, -1);
    titleLines[1] = `${lastLine}…`;
  }
  const titleLineHeight = titleFontSize * 1.2;
  const titleStartY = 220 - ((titleLines.length - 1) * titleLineHeight) / 2;
  titleLines.forEach((line, index) => {
    context.fillText(line, PHOTO_CENTER_X, titleStartY + index * titleLineHeight, 920);
  });
  context.font = '500 28px "Plus Jakarta Sans", sans-serif';
  const eventDate = formatEventDate(event.starts_at, event.ends_at);
  if (eventDate) context.fillText(eventDate, PHOTO_CENTER_X, 330, 920);

  context.shadowBlur = 0;
  context.save();
  context.beginPath();
  context.arc(PHOTO_CENTER_X, PHOTO_CENTER_Y, PHOTO_SIZE / 2, 0, Math.PI * 2);
  context.clip();
  if (photo) {
    const photoScale = Math.max(PHOTO_SIZE / photo.naturalWidth, PHOTO_SIZE / photo.naturalHeight) * zoom;
    const photoWidth = photo.naturalWidth * photoScale;
    const photoHeight = photo.naturalHeight * photoScale;
    context.drawImage(photo, PHOTO_CENTER_X - photoWidth / 2 + offset.x, PHOTO_CENTER_Y - photoHeight / 2 + offset.y, photoWidth, photoHeight);
  } else {
    context.fillStyle = '#b9b7c4';
    context.beginPath();
    context.arc(PHOTO_CENTER_X, PHOTO_CENTER_Y - 55, 92, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(PHOTO_CENTER_X, PHOTO_CENTER_Y + 145, 185, Math.PI, 0);
    context.fill();
  }
  context.restore();

  context.beginPath();
  context.arc(PHOTO_CENTER_X, PHOTO_CENTER_Y, PHOTO_SIZE / 2, 0, Math.PI * 2);
  context.lineWidth = 12;
  context.strokeStyle = '#ffffff';
  context.stroke();

  context.shadowBlur = 14;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  let nameFontSize = 38;
  let nameLines: string[];
  do {
    context.font = `800 ${nameFontSize}px "Bricolage Grotesque", sans-serif`;
    nameLines = wrapText(context, attendeeName.trim().slice(0, 80) || 'Votre nom', 920);
    if (nameLines.length <= 2 || nameFontSize <= 28) break;
    nameFontSize -= 2;
  } while (nameFontSize > 0);
  if (nameLines.length > 2) {
    nameLines = nameLines.slice(0, 2);
    let lastLine = nameLines[1];
    while (lastLine && context.measureText(`${lastLine}…`).width > 920) lastLine = lastLine.slice(0, -1);
    nameLines[1] = `${lastLine}…`;
  }
  const nameLineHeight = nameFontSize * 1.2;
  const nameStartY = 1060 - ((nameLines.length - 1) * nameLineHeight) / 2;
  nameLines.forEach((line, index) => context.fillText(line, PHOTO_CENTER_X, nameStartY + index * nameLineHeight, 920));
  context.font = '900 58px "Plus Jakarta Sans", sans-serif';
  context.fillText('J’y serai', PHOTO_CENTER_X, 1190, 940);
  context.shadowBlur = 0;
};

export const EventBadgePage: React.FC<EventBadgePageProps> = ({ slug, navigate }) => {
  const [data, setData] = useState<EventDetailPayload | null>(null);
  const [error, setError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [coverImage, setCoverImage] = useState<HTMLImageElement | null>(null);
  const [coverStatus, setCoverStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previewError, setPreviewError] = useState('');
  const [attendeeName, setAttendeeName] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [fontsReady, setFontsReady] = useState(false);
  const photoRef = useRef<HTMLImageElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const coverUrl = data?.event.cover_image ? `/api/events/${encodeURIComponent(slug)}/badge-cover` : '';
  const coverReady = coverStatus === 'ready';

  useEffect(() => {
    let active = true;
    Promise.all([
      document.fonts.load('800 48px "Bricolage Grotesque"'),
      document.fonts.load('500 28px "Plus Jakarta Sans"'),
      document.fonts.ready,
    ]).then(() => { if (active) setFontsReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<EventDetailPayload>(`/api/events/${slug}`)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError && err.status === 404
          ? 'Cet événement n’est pas disponible.'
          : 'Impossible de charger les informations de l’événement.');
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    let active = true;
    setCoverImage(null);
    if (!coverUrl) {
      setCoverStatus('ready');
      return () => {
        active = false;
      };
    }

    setCoverStatus('loading');
    loadImage(coverUrl)
      .then((image) => {
        if (!active) return;
        setCoverImage(image);
        setCoverStatus('ready');
      })
      .catch(() => {
        if (active) {
          setCoverImage(null);
          setCoverStatus('ready');
        }
      });
    return () => {
      active = false;
    };
  }, [coverUrl]);

  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  const choosePhoto = (file?: File) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoLoaded(false);
    setPhotoError('');
    setPreviewError('');
    setExportError('');
    setOffset({ x: 0, y: 0 });
    setZoom(1);
    setPhotoUrl(file ? URL.createObjectURL(file) : '');
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!photoLoaded || !coverReady) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const deltaX = (event.clientX - dragRef.current.x) * BADGE_WIDTH / bounds.width;
    const deltaY = (event.clientY - dragRef.current.y) * BADGE_HEIGHT / bounds.height;
    dragRef.current = { x: event.clientX, y: event.clientY };
    setOffset((current) => ({ x: current.x + deltaX, y: current.y + deltaY }));
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const photo = photoRef.current;
    const event = data?.event;
    if (!canvas || !event || !coverReady || !fontsReady) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setPreviewError('Votre navigateur ne permet pas de créer l’aperçu du badge.');
      return;
    }
    try {
      renderBadge(context, event, coverImage, photo?.naturalWidth ? photo : null, attendeeName, zoom, offset);
      setPreviewError('');
    } catch {
      setPreviewError('Impossible de dessiner les images du badge. Vérifiez la photo et les autorisations de la couverture.');
    }
  }, [data, coverImage, coverReady, fontsReady, photoLoaded, photoUrl, attendeeName, zoom, offset]);

  const downloadBadge = async () => {
    const photo = photoRef.current;
    const event = data?.event;
    if (!event || !coverReady) return;

    setExportError('');
    setExporting(true);
    try {
      await Promise.all([document.fonts.ready, photo ? waitForImage(photo) : Promise.resolve(), coverImage ? waitForImage(coverImage) : Promise.resolve()]);
      const canvas = document.createElement('canvas');
      canvas.width = BADGE_WIDTH;
      canvas.height = BADGE_HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Votre navigateur ne permet pas de créer l’image du badge.');
      renderBadge(context, event, coverImage, photo?.naturalWidth ? photo : null, attendeeName, zoom, offset);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('La création du badge a échoué.'));
        }, 'image/png');
      });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `badge-${event.slug}.png`;
      link.click();
      URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      setExportError(err instanceof DOMException && err.name === 'SecurityError'
        ? 'La couverture ne permet pas l’export. Vérifiez les autorisations CORS de l’image sur R2, puis réessayez.'
        : err instanceof Error ? err.message : 'Impossible de télécharger le badge.');
    } finally {
      setExporting(false);
    }
  };

  if (!data && !error) {
    return <section className="section section-mist" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center' }}><PegtopLoader label="Chargement de l’événement…" /></section>;
  }

  if (!data || data.event.badge_enabled !== 1) {
    return (
      <section className="section section-mist" style={{ minHeight: '70vh' }}>
        <div className="container">
          <div className="vl-card" style={{ maxWidth: 560, margin: '0 auto', padding: 32, textAlign: 'center' }}>
            <h1>Badge indisponible</h1>
            <p className="text-soft" style={{ marginTop: 10 }}>{error || 'L’organisateur n’a pas activé le badge pour cet événement.'}</p>
            <button type="button" className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => navigate(`/e/${slug}/billets`)}>
              Retour à la billetterie
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { event } = data;

  return (
    <section className="section section-mist" style={{ minHeight: '80vh' }}>
      <div className="container">
        <button type="button" className="btn btn-secondary btn-sm" style={{ marginBottom: 20 }} onClick={() => navigate(`/e/${slug}/billets`)}>
          ← Retour à la billetterie
        </button>
        <div style={{ maxWidth: 1040, margin: '0 auto' }}>
          <div style={{ marginBottom: 24 }}>
            <h1>Créez votre badge « J’y serai »</h1>
            <p className="text-soft" style={{ marginTop: 8 }}>
              Choisissez une photo, déplacez-la dans le cercle et ajustez le zoom.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 28, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="vl-card" style={{ padding: 20 }}>
                <label className="vl-label" htmlFor="badge-name">Votre nom</label>
                <input
                  id="badge-name"
                  type="text"
                  maxLength={80}
                  className="vl-input"
                  style={{ marginTop: 8, marginBottom: 14 }}
                  value={attendeeName}
                  onChange={(eventChange) => setAttendeeName(eventChange.target.value)}
                  placeholder="Nom à afficher sur le badge"
                />
                <label className="vl-label" htmlFor="badge-photo">Votre photo</label>
                <input
                  id="badge-photo"
                  type="file"
                  accept="image/*"
                  className="vl-input"
                  style={{ marginTop: 8 }}
                  onChange={(eventChange) => choosePhoto(eventChange.target.files?.[0])}
                />
                <p className="text-soft" style={{ fontSize: '0.82rem', marginTop: 10 }}>
                  La photo reste uniquement dans votre navigateur : elle n’est jamais envoyée ni enregistrée sur nos serveurs. Elle disparaît lorsque vous quittez cette page.
                </p>
              </div>
              {photoUrl && (
                <div className="vl-card" style={{ padding: 20 }}>
                  <label className="vl-label" htmlFor="badge-zoom">Zoom</label>
                  <input
                    id="badge-zoom"
                    type="range"
                    min="1"
                    max="3"
                    step="0.05"
                    value={zoom}
                    onChange={(eventChange) => setZoom(Number(eventChange.target.value))}
                    style={{ display: 'block', width: '100%', marginTop: 10 }}
                  />
                  <p className="text-soft" style={{ fontSize: '0.8rem', marginTop: 6 }}>Faites glisser la photo dans le cercle pour la cadrer.</p>
                </div>
              )}
              {exportError && <p role="alert" style={{ color: 'var(--danger)' }}>{exportError}</p>}
              <button type="button" className="btn btn-primary" disabled={!coverReady || exporting} onClick={downloadBadge}>
                {exporting ? 'Création du badge…' : 'Télécharger mon badge PNG'}
              </button>
            </div>

            <div style={{ width: '100%', maxWidth: 400, justifySelf: 'center' }}>
              {photoUrl && (
                <img
                  ref={photoRef}
                  src={photoUrl}
                  alt=""
                  onLoad={() => {
                    setPhotoLoaded(true);
                    setPhotoError('');
                  }}
                  onError={() => {
                    setPhotoLoaded(false);
                    setPhotoError('Impossible de lire cette image. Choisissez un autre fichier.');
                  }}
                  style={{ display: 'none' }}
                />
              )}
              {photoError ? (
                <div
                  role="alert"
                  style={{
                    aspectRatio: '4 / 5',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 24,
                    borderRadius: 20,
                    background: '#28205c',
                    color: '#fff',
                    textAlign: 'center',
                  }}
                >
                  {photoError}
                </div>
              ) : !coverReady ? (
                <div
                  aria-label="Aperçu du badge en attente des images"
                  style={{
                    aspectRatio: '4 / 5',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 24,
                    borderRadius: 20,
                    background: '#28205c',
                    color: '#fff',
                    textAlign: 'center',
                    boxShadow: '0 18px 50px rgba(37, 32, 77, 0.16)',
                  }}
                >
                  Chargement de la couverture…
                </div>
              ) : (
                <div style={{ position: 'relative' }}>
                  <canvas
                    ref={previewCanvasRef}
                    width={BADGE_WIDTH}
                    height={BADGE_HEIGHT}
                    role="img"
                    aria-label={`Aperçu du badge : ${event.title}, ${attendeeName || 'Votre nom'}, J’y serai`}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={() => { dragRef.current = null; }}
                    onPointerCancel={() => { dragRef.current = null; }}
                    style={{
                      display: 'block',
                      width: '100%',
                      height: 'auto',
                      aspectRatio: '4 / 5',
                      borderRadius: 20,
                      boxShadow: '0 18px 50px rgba(37, 32, 77, 0.16)',
                      touchAction: 'none',
                      cursor: 'grab',
                    }}
                  />
                  {previewError && (
                    <div
                      role="alert"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        placeItems: 'center',
                        padding: 24,
                        borderRadius: 20,
                        background: '#28205c',
                        color: '#fff',
                        textAlign: 'center',
                      }}
                    >
                      {previewError}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

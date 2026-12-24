'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { AppConfig } from '../components/PublicLayout';
import { PegtopLoader } from '../components/PegtopLoader';
import { apiFetch, ApiError } from '../lib/api';
import { formatDateShort } from '../lib/format';
import type { EventDetailPayload } from './EventDetailPage';

type EventBadgePageProps = {
  slug: string;
  config: AppConfig;
  navigate: (path: string) => void;
};

export const EventBadgePage: React.FC<EventBadgePageProps> = ({ slug, navigate }) => {
  const [data, setData] = useState<EventDetailPayload | null>(null);
  const [error, setError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [attendeeName, setAttendeeName] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const photoRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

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

  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [photoUrl]);

  const choosePhoto = (file?: File) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoLoaded(false);
    setOffset({ x: 0, y: 0 });
    setZoom(1);
    setPhotoUrl(file ? URL.createObjectURL(file) : '');
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!photoUrl) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const deltaX = event.clientX - dragRef.current.x;
    const deltaY = event.clientY - dragRef.current.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    setOffset((current) => ({ x: current.x + deltaX, y: current.y + deltaY }));
  };

  const drawCover = (context: CanvasRenderingContext2D, image: HTMLImageElement) => {
    const width = 1080;
    const height = 390;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.save();
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    context.restore();
  };

  const downloadBadge = async () => {
    const photo = photoRef.current;
    const event = data?.event;
    if (!photo || !photo.complete || !photo.naturalWidth || !event) return;

    setExportError('');
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Votre navigateur ne permet pas de créer l’image du badge.');

      context.fillStyle = '#f4f2ff';
      context.fillRect(0, 0, canvas.width, canvas.height);

      if (event.cover_image) {
        try {
          const cover = new Image();
          cover.crossOrigin = 'anonymous';
          cover.src = event.cover_image;
          await new Promise<void>((resolve, reject) => {
            cover.onload = () => resolve();
            cover.onerror = () => reject(new Error('Image de couverture indisponible.'));
          });
          drawCover(context, cover);
        } catch {
          context.fillStyle = '#28205c';
          context.fillRect(0, 0, canvas.width, 390);
        }
      }

      const gradient = context.createLinearGradient(0, 0, 0, 390);
      gradient.addColorStop(0, 'rgba(20, 16, 54, 0.12)');
      gradient.addColorStop(1, 'rgba(20, 16, 54, 0.72)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 1080, 390);
      context.fillStyle = '#ffffff';
      context.font = '700 34px Arial, sans-serif';
      context.fillText('VOTESLAB', 54, 72);

      context.fillStyle = '#25204d';
      context.textAlign = 'center';
      context.font = '700 46px Arial, sans-serif';
      const title = event.title.length > 36 ? `${event.title.slice(0, 34)}…` : event.title;
      context.fillText(title, 540, 470, 980);

      const photoSize = 450;
      const photoCenterX = 540;
      const photoCenterY = 760;
      context.save();
      context.beginPath();
      context.arc(photoCenterX, photoCenterY, photoSize / 2, 0, Math.PI * 2);
      context.clip();
      const imageScale = Math.max(photoSize / photo.naturalWidth, photoSize / photo.naturalHeight) * zoom;
      const imageWidth = photo.naturalWidth * imageScale;
      const imageHeight = photo.naturalHeight * imageScale;
      const exportOffsetScale = 2.55;
      context.drawImage(
        photo,
        photoCenterX - imageWidth / 2 + offset.x * exportOffsetScale,
        photoCenterY - imageHeight / 2 + offset.y * exportOffsetScale,
        imageWidth,
        imageHeight,
      );
      context.restore();
      context.beginPath();
      context.arc(photoCenterX, photoCenterY, photoSize / 2, 0, Math.PI * 2);
      context.lineWidth = 12;
      context.strokeStyle = '#ffffff';
      context.stroke();

      context.fillStyle = '#5b45d6';
      context.font = '800 32px Arial, sans-serif';
      context.fillText(formatDateShort(event.starts_at), 540, 1075);
      context.fillStyle = '#5b5a70';
      context.font = '500 26px Arial, sans-serif';
      context.fillText([event.venue || event.address, event.city, event.country].filter(Boolean).join(' · '), 540, 1120, 980);
      context.fillStyle = '#25204d';
      context.font = '700 34px Arial, sans-serif';
      context.fillText(attendeeName.trim().slice(0, 42), 540, 1180, 980);
      context.fillStyle = '#25204d';
      context.font = '900 66px Arial, sans-serif';
      context.fillText('J’Y SERAI !', 540, 1240);
      context.fillStyle = '#77748b';
      context.font = '500 22px Arial, sans-serif';
      context.fillText('Partagé avec VotesLab', 540, 1302);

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
      setExportError(err instanceof Error ? err.message : 'Impossible de télécharger le badge.');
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
  const location = [event.venue || event.address, event.city, event.country].filter(Boolean).join(' · ');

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
              <button type="button" className="btn btn-primary" disabled={!photoLoaded || !attendeeName.trim() || exporting} onClick={downloadBadge}>
                {exporting ? 'Création du badge…' : 'Télécharger mon badge PNG'}
              </button>
            </div>

            <div
              aria-label="Aperçu du badge"
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 400,
                aspectRatio: '4 / 5',
                justifySelf: 'center',
                overflow: 'hidden',
                borderRadius: 28,
                background: '#f4f2ff',
                boxShadow: '0 18px 50px rgba(37, 32, 77, 0.16)',
                textAlign: 'center',
              }}
            >
              <div style={{ position: 'absolute', inset: '0 0 auto', height: '31%', background: `linear-gradient(0deg, rgba(20,16,54,.68), rgba(20,16,54,.08)), url("${event.cover_image}") center/cover`, color: '#fff', textAlign: 'left', padding: 22, fontWeight: 800, letterSpacing: 2 }}>
                VOTESLAB
              </div>
              <div style={{ position: 'absolute', top: '34%', left: 18, right: 18, color: '#25204d', fontWeight: 800, fontSize: 'clamp(1.05rem, 4vw, 1.4rem)' }}>
                {event.title}
              </div>
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={() => { dragRef.current = null; }}
                onPointerCancel={() => { dragRef.current = null; }}
                style={{
                  position: 'absolute',
                  top: '43%',
                  left: '50%',
                  width: '48%',
                  aspectRatio: '1',
                  transform: 'translateX(-50%)',
                  overflow: 'hidden',
                  borderRadius: '50%',
                  border: '6px solid #fff',
                  background: '#dedaf6',
                  touchAction: 'none',
                  cursor: photoUrl ? 'grab' : 'default',
                  boxShadow: '0 8px 25px rgba(37, 32, 77, .18)',
                }}
              >
                {photoUrl ? (
                  <img
                    ref={photoRef}
                    src={photoUrl}
                    alt="Aperçu de votre photo pour le badge"
                    onLoad={() => setPhotoLoaded(true)}
                    onError={() => {
                      setPhotoLoaded(false);
                      setExportError('Impossible de lire cette image. Choisissez un autre fichier.');
                    }}
                    draggable={false}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                  />
                ) : (
                  <span className="text-soft" style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: '0.8rem' }}>Votre photo ici</span>
                )}
              </div>
              <div style={{ position: 'absolute', top: '78%', left: 10, right: 10, color: '#5b45d6', fontWeight: 800 }}>
                {formatDateShort(event.starts_at)}
                <div style={{ color: '#5b5a70', fontWeight: 500, fontSize: '0.8rem', marginTop: 4 }}>{location}</div>
                <div style={{ color: '#25204d', fontWeight: 700, marginTop: 8 }}>{attendeeName || 'Votre nom'}</div>
              </div>
              <div style={{ position: 'absolute', bottom: '3%', left: 0, right: 0, color: '#25204d', fontWeight: 900, fontSize: '1.55rem' }}>J’Y SERAI !</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

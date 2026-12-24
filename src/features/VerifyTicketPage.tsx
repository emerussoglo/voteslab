import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { apiFetch } from '../lib/api';
import { formatDateShort } from '../lib/format';
import { DigitalTicketCard, type DigitalTicketData } from '../components/DigitalTicketCard';
import { Icon } from '../components/Icons';
import { PegtopLoader } from '../components/PegtopLoader';
import type { AppConfig } from '../components/PublicLayout';

interface VerifyResult {
  valid: boolean;
  status: string;
  usedAt?: string | null;
  message?: string;
  ticket?: {
    code: string;
    eventTitle: string;
    city: string;
    startsAt: string;
    ticketTypeName: string;
    buyerName: string;
    buyerPhone?: string;
    buyerEmail?: string;
    paidAt?: string | null;
  };
}

export const VerifyTicketPage: React.FC<{
  initialCode?: string;
  config: AppConfig;
}> = ({ initialCode, config }) => {
  const [code, setCode] = useState(initialCode || '');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const checkCode = async (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await apiFetch<VerifyResult>(`/api/tickets/verify/${encodeURIComponent(clean)}`);
      setResult(res);
    } catch {
      setResult({ valid: false, status: 'invalid', message: 'Impossible de vérifier ce code.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) checkCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    if (!cameraOn) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
        const scanFrame = () => {
          const v = videoRef.current;
          if (v && v.readyState === v.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(img.data, img.width, img.height);
            if (qr?.data) {
              setCode(qr.data);
              setCameraOn(false);
              checkCode(qr.data);
              return;
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };
        rafId = requestAnimationFrame(scanFrame);
      })
      .catch(() => setCameraOn(false));

    return () => {
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn]);

  return (
    <section className="section section-mist" style={{ minHeight: '75vh' }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <span className="pill-badge pill-accent" style={{ marginBottom: 12 }}>
            Contrôle d’authenticité
          </span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 3rem)' }}>Vérifier un billet</h1>
          <p className="text-soft" style={{ marginTop: 10 }}>
            Saisissez le code indiqué sur le billet ou scannez son QR code avec votre caméra.
          </p>
        </div>

        <div className="vl-card" style={{ padding: 28 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              checkCode(code);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div className="vl-field">
              <label className="vl-label" htmlFor="verify-code">Code ou signature QR du billet</label>
              <input
                id="verify-code"
                type="text"
                className="vl-input"
                placeholder="VL-XXXX-XXXX"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading}>
                {loading && <span className="btn-spinner" />}
                Vérifier maintenant
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCameraOn((v) => !v)}
              >
                <Icon name="camera" size={18} />
                {cameraOn ? 'Arrêter caméra' : 'Scanner QR'}
              </button>
            </div>
          </form>

          {cameraOn && (
            <div style={{ marginTop: 20, borderRadius: 18, overflow: 'hidden', backgroundColor: 'var(--ink)' }}>
              <video ref={videoRef} playsInline muted style={{ width: '100%', maxHeight: 300, objectFit: 'cover' }} />
            </div>
          )}

          {result && (
            <div
              style={{
                marginTop: 24,
                padding: 22,
                borderRadius: 20,
                backgroundColor:
                  result.status === 'valid'
                    ? 'var(--ok-tint)'
                    : result.status === 'used'
                      ? 'var(--warn-tint)'
                      : 'var(--danger-tint)',
                color:
                  result.status === 'valid'
                    ? 'var(--ok)'
                    : result.status === 'used'
                      ? 'var(--warn)'
                      : 'var(--danger)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: '1.15rem' }}>
                <Icon name={result.status === 'valid' ? 'check' : 'alert'} size={22} />
                <span>
                  {result.status === 'valid'
                    ? 'Billet valide et authentique'
                    : result.status === 'used'
                      ? 'Billet déjà utilisé'
                      : 'Billet invalide'}
                </span>
              </div>

              {result.message && <p style={{ marginTop: 8, fontSize: '0.94rem' }}>{result.message}</p>}

              {result.status === 'used' && result.usedAt && (
                <p style={{ marginTop: 6, fontSize: '0.9rem', fontWeight: 600 }}>
                  Scanné le {new Date(result.usedAt).toLocaleString('fr-FR')}
                </p>
              )}

              {result.ticket && (
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 14,
                    borderTop: '1px solid rgba(0,0,0,0.1)',
                    color: 'var(--text)',
                    fontSize: '0.9rem',
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <div><strong>Événement :</strong> {result.ticket.eventTitle}</div>
                  <div><strong>Catégorie :</strong> {result.ticket.ticketTypeName}</div>
                  <div><strong>Ville &amp; Date :</strong> {result.ticket.city} · {formatDateShort(result.ticket.startsAt)}</div>
                  <div><strong>Nom du titulaire :</strong> {result.ticket.buyerName}</div>
                  {result.ticket.paidAt && <div><strong>Paiement :</strong> {new Date(result.ticket.paidAt).toLocaleString('fr-FR')}</div>}
                  {result.ticket.buyerEmail && <div><strong>E-mail :</strong> {result.ticket.buyerEmail}</div>}
                  {result.ticket.buyerPhone && <div><strong>Téléphone :</strong> {result.ticket.buyerPhone}</div>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export const PublicTicketViewPage: React.FC<{
  code: string;
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ code, config, navigate }) => {
  const [ticket, setTicket] = useState<DigitalTicketData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    apiFetch<{ ticket: DigitalTicketData }>(`/api/tickets/${encodeURIComponent(code)}`)
      .then((r) => setTicket(r.ticket))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [code]);

  useEffect(() => {
    setTicket(null);
    load();
  }, [load, loadAttempt]);

  return (
    <section className="section section-mist" style={{ minHeight: '80vh' }}>
      <div className="container">
        {error ? (
          <div className="vl-card" style={{ maxWidth: 480, margin: '0 auto', padding: 32, textAlign: 'center' }}>
            <h3>Billet introuvable</h3>
            <p className="text-soft" style={{ marginTop: 8, marginBottom: 20 }}>{error}</p>
            <button type="button" className="btn btn-secondary" style={{ marginRight: 10 }} onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
              Réessayer
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
              Retour à l’accueil
            </button>
          </div>
        ) : !ticket ? (
          <div style={{ minHeight: 320, display: 'grid', placeItems: 'center' }}>
            <PegtopLoader label={loading ? 'Chargement du billet…' : 'Chargement en cours…'} />
          </div>
        ) : (
          <DigitalTicketCard ticket={ticket} siteName={config.siteName} onUpdated={load} />
        )}
      </div>
    </section>
  );
};

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { apiFetch } from '../../../lib/api';
import { Icon } from '../../../components/Icons';

interface ScannerEvent {
  id: string;
  title: string;
  starts_at: string;
  status: string;
  role: 'owner' | 'gestionnaire' | 'scanner';
  capacity: number;
  checked_in: number;
}

interface ScanResult {
  valid: boolean;
  status: string;
  message: string;
  usedAt?: string | null;
  usedBy?: string | null;
  ticket?: {
    code: string;
    buyerName: string;
    buyerPhone?: string;
    buyerEmail?: string;
    ticketTypeName: string;
    eventTitle: string;
    paidAt?: string | null;
  };
}

interface ScannerDetail {
  event: { id: string; title: string };
  totals: { capacity: number; issued: number; checkedIn: number };
}

interface ScannerTicket {
  id: string;
  code: string;
  buyerName: string;
  buyerPhone: string;
  status: string;
  usedAt: string | null;
  usedBy?: string | null;
  ticketTypeName: string;
}

export function TicketScannerPage({
  initialEventId = '',
  navigate,
}: {
  initialEventId?: string;
  navigate: (path: string) => void;
}) {
  const [events, setEvents] = useState<ScannerEvent[]>([]);
  const [eventId, setEventId] = useState('');
  const [detail, setDetail] = useState<ScannerDetail | null>(null);
  const [tickets, setTickets] = useState<ScannerTicket[]>([]);
  const [code, setCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ScannerTicket[]>([]);
  const [searchError, setSearchError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [scanLoading, setScanLoading] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanningRef = useRef(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ events: ScannerEvent[] }>('/api/dashboard/scanner/events');
      setEvents(response.events);
      setEventId((current) => {
        if (initialEventId && response.events.some((event) => event.id === initialEventId)) return initialEventId;
        return current && response.events.some((event) => event.id === current) ? current : '';
      });
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, [initialEventId]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) {
      setDetail(null);
      return;
    }
    try {
      setDetail(await apiFetch<ScannerDetail>(`/api/dashboard/scanner/events/${encodeURIComponent(id)}`));
      setError('');
    } catch (loadError) {
      setDetail(null);
      setError((loadError as Error).message);
    }
  }, []);

  const loadTickets = useCallback(async (id: string) => {
    if (!id) {
      setTickets([]);
      return;
    }
    try {
      const response = await apiFetch<{ tickets: ScannerTicket[] }>(
        `/api/dashboard/scanner/events/${encodeURIComponent(id)}/tickets`,
      );
      setTickets(response.tickets);
    } catch (loadError) {
      setTickets([]);
      setError((loadError as Error).message);
    }
  }, []);

  useEffect(() => {
    setSuggestions([]);
    setSearchError('');
    if (!eventId || searchQuery.trim().length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      apiFetch<{ tickets: ScannerTicket[] }>(
        `/api/dashboard/scanner/events/${encodeURIComponent(eventId)}/tickets/search?q=${encodeURIComponent(searchQuery.trim())}`,
      )
        .then((response) => {
          if (active) setSuggestions(response.tickets);
        })
        .catch((searchFailure: unknown) => {
          if (active) setSearchError((searchFailure as Error).message);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [eventId, searchQuery]);

  useEffect(() => { void loadEvents(); }, [loadEvents]);
  useEffect(() => {
    void loadDetail(eventId);
    void loadTickets(eventId);
  }, [eventId, loadDetail, loadTickets]);

  useEffect(() => {
    if (!eventId) return;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      void loadDetail(eventId);
      void loadTickets(eventId);
    };
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [eventId, loadDetail, loadTickets]);

  const performScan = useCallback(async (value: string) => {
    if (!value.trim() || scanningRef.current) return;
    scanningRef.current = true;
    setScanLoading(true);
    setResult(null);
    setError('');
    try {
      const scanResult = await apiFetch<ScanResult>('/api/dashboard/tickets/scan', {
        method: 'POST',
        body: JSON.stringify({ code: value.trim(), eventId }),
      });
      setResult(scanResult);
      setSearchQuery('');
      setSuggestions([]);
      setCode('');
    } catch (scanError) {
      setError((scanError as Error).message);
    } finally {
      scanningRef.current = false;
      setScanLoading(false);
    }
  }, [eventId, loadDetail, loadTickets]);

  const selectSuggestion = (ticket: ScannerTicket) => void performScan(ticket.code);

  const validateEntry = async () => {
    if (!result?.ticket || result.status !== 'valid' || !eventId) return;
    setScanLoading(true);
    setError('');
    try {
      const validated = await apiFetch<ScanResult>('/api/dashboard/tickets/validate', {
        method: 'POST',
        body: JSON.stringify({ code: result.ticket.code, eventId }),
      });
      setResult({ ...result, ...validated, ticket: result.ticket });
      await Promise.all([loadDetail(eventId), loadTickets(eventId)]);
    } catch (validationError) {
      setError((validationError as Error).message);
    } finally {
      setScanLoading(false);
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    let stream: MediaStream | null = null;
    let frameId = 0;
    let active = true;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraActive(false);
      setError('La caméra n’est pas disponible dans ce navigateur. Saisissez le code du billet manuellement.');
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then((cameraStream) => {
        if (!active) {
          cameraStream.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = cameraStream;
        if (videoRef.current) {
          videoRef.current.srcObject = cameraStream;
          void videoRef.current.play().catch((playError: unknown) => {
            setError(`Impossible de démarrer l’aperçu caméra : ${(playError as Error).message}`);
          });
        }
        const scanFrame = () => {
          const video = videoRef.current;
          if (video && context && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && !scanningRef.current) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(image.data, image.width, image.height);
            if (qr?.data) {
              setCameraActive(false);
              void performScan(qr.data);
              return;
            }
          }
          frameId = requestAnimationFrame(scanFrame);
        };
        frameId = requestAnimationFrame(scanFrame);
      })
      .catch((cameraError: unknown) => {
        setCameraActive(false);
        setError(`Accès à la caméra refusé ou indisponible : ${(cameraError as Error).message}`);
      });
    return () => {
      active = false;
      cancelAnimationFrame(frameId);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraActive, performScan]);

  const selectedEvent = events.find((event) => event.id === eventId);
  const filteredTickets = tickets.filter((ticket) => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return !query || `${ticket.buyerName} ${ticket.code} ${ticket.buyerPhone}`.toLocaleLowerCase().includes(query);
  });

  return (
    <section className="dash-animate-in" aria-busy={loading}>
      <header className="dash-page-head">
        <div>
          <div className="dash-eyebrow">Contrôle d’accès</div>
          <h1>Scanner un billet</h1>
          <p className="text-soft">Choisissez une billetterie, puis scannez le QR code ou saisissez son code.</p>
        </div>
      </header>
      {error && <div className="dash-card" role="alert" style={{ marginBottom: 16, color: 'var(--danger)' }}>{error}</div>}
      {loading ? (
        <div className="dash-card" role="status" style={{ padding: 28 }}>Chargement des billetteries autorisées…</div>
      ) : events.length === 0 ? (
        <div className="dash-card" style={{ padding: 28 }}>Aucune billetterie disponible pour le contrôle.</div>
      ) : !eventId ? (
        <div className="dash-scanner-event-list">
          {events.map((event) => (
            <button
              key={event.id}
              type="button"
              className="dash-card dash-scanner-event-card"
              onClick={() => navigate(`/dashboard/scanner/${encodeURIComponent(event.id)}`)}
            >
              <span className="dash-eyebrow">{event.role === 'scanner' ? 'Scanneur' : event.role === 'gestionnaire' ? 'Gestionnaire' : 'Propriétaire'}</span>
              <strong>{event.title}</strong>
              <span className="text-soft">{new Date(event.starts_at).toLocaleDateString('fr-FR')}</span>
              <span className="pill-badge pill-neutral">{event.checked_in} entrée(s) contrôlée(s)</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="dash-card" style={{ display: 'grid', gap: 18, maxWidth: 760 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="dash-eyebrow">{selectedEvent?.role === 'scanner' ? 'Scanneur' : selectedEvent?.role === 'gestionnaire' ? 'Gestionnaire' : 'Propriétaire'}</div>
              <h2>{selectedEvent?.title || detail?.event.title || 'Événement'}</h2>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/dashboard/scanner')}>
              ← Retour aux événements
            </button>
          </div>
          {selectedEvent && detail && (
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <div className="pill-badge pill-neutral" role="status">
                {detail.totals.checkedIn} entrés / {tickets.length} billets
              </div>
              {selectedEvent.role !== 'owner' && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={leaving}
                  onClick={async () => {
                    setLeaving(true);
                    setError('');
                    try {
                      await apiFetch(`/api/dashboard/events/${encodeURIComponent(eventId)}/collaborators/leave`, { method: 'POST' });
                      await loadEvents();
                    } catch (leaveError) {
                      setError((leaveError as Error).message);
                    } finally {
                      setLeaving(false);
                    }
                  }}
                >
                  {leaving ? 'Sortie en cours…' : 'Quitter cette équipe'}
                </button>
              )}
            </div>
          )}
          {cameraActive && (
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label="Aperçu de la caméra"
              style={{ width: '100%', maxHeight: 420, borderRadius: 18, background: '#101114', objectFit: 'cover' }}
            />
          )}
          <button type="button" className="btn btn-primary" onClick={() => { setError(''); setCameraActive((active) => !active); }}>
            <Icon name="camera" size={17} /> {cameraActive ? 'Fermer la caméra' : 'Activer la caméra'}
          </button>
          <form onSubmit={(event) => { event.preventDefault(); void performScan(code); }} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              className="vl-input"
              autoComplete="off"
              aria-label="Code du billet"
              placeholder="Code manuel ou valeur du QR…"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              style={{ flex: '1 1 240px' }}
            />
            <button type="submit" className="btn btn-dark" disabled={!code.trim() || scanLoading}>
              {scanLoading ? 'Recherche…' : 'Rechercher le billet'}
            </button>
          </form>
          <div className="vl-field">
            <label className="vl-label" htmlFor="scanner-ticket-search">Recherche par nom ou code</label>
            <input
              id="scanner-ticket-search"
              className="vl-input"
              autoComplete="off"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Saisissez au moins 2 caractères"
            />
            {searchError && <p role="alert" style={{ color: 'var(--danger)', marginTop: 6 }}>{searchError}</p>}
            {suggestions.length > 0 && (
              <div role="listbox" aria-label="Billets correspondants" className="dash-card" style={{ padding: 8, marginTop: 8, display: 'grid', gap: 4 }}>
                {suggestions.map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    role="option"
                    aria-selected="false"
                    className="dash-nav-btn"
                    onClick={() => selectSuggestion(ticket)}
                    style={{ whiteSpace: 'normal' }}
                  >
                    <span>{ticket.buyerName} · {ticket.ticketTypeName}</span>
                    <span className="text-soft">{ticket.code} · {ticket.status === 'valid' ? 'Valide' : ticket.status === 'used' ? 'Déjà utilisé' : 'Annulé'}</span>
                  </button>
                ))}
              </div>
            )}
            {searchQuery.trim().length >= 2 && !suggestions.length && !searchError && (
              <p className="text-soft" style={{ marginTop: 6 }}>Aucun billet correspondant.</p>
            )}
          </div>
          {result?.ticket && (
            <div className="dash-card" role={result.status === 'valid' ? 'status' : 'alert'} style={{ padding: 20, borderColor: result.status === 'used' || result.status === 'cancelled' ? 'var(--danger)' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <h2 style={{ fontSize: '1.1rem' }}>Fiche du billet</h2>
                <span className={`pill-badge ${result.status === 'valid' || result.status === 'validated' ? 'pill-ok' : 'pill-danger'}`}>
                  {result.status === 'valid' ? 'Valide — entrée non validée' : result.status === 'validated' ? 'Entrée validée' : result.status === 'used' ? 'Déjà utilisé' : 'Annulé / invalide'}
                </span>
              </div>
              <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, margin: '16px 0' }}>
                <div><dt className="text-soft">Participant</dt><dd>{result.ticket.buyerName}</dd></div>
                <div><dt className="text-soft">Type de billet</dt><dd>{result.ticket.ticketTypeName}</dd></div>
                <div><dt className="text-soft">Téléphone</dt><dd>{result.ticket.buyerPhone || '—'}</dd></div>
                <div><dt className="text-soft">E-mail</dt><dd>{result.ticket.buyerEmail || '—'}</dd></div>
                <div><dt className="text-soft">Paiement</dt><dd>{result.ticket.paidAt ? new Date(result.ticket.paidAt).toLocaleString('fr-FR') : '—'}</dd></div>
                <div><dt className="text-soft">Code billet</dt><dd className="tabular-nums">{result.ticket.code}</dd></div>
              </dl>
              {result.message && <p style={{ color: result.status === 'used' || result.status === 'cancelled' ? 'var(--danger)' : 'var(--text-soft)', marginBottom: 12 }}>{result.message}</p>}
              {result.status === 'valid' && (
                <button type="button" className="btn btn-primary" disabled={scanLoading} onClick={() => void validateEntry()}>
                  {scanLoading ? 'Validation en cours…' : 'Valider l’entrée'}
                </button>
              )}
              {result.status === 'used' && result.usedAt && (
                <p style={{ color: 'var(--danger)', fontWeight: 700 }}>Déjà utilisé le {new Date(result.usedAt).toLocaleString('fr-FR')}{result.usedBy ? ` par ${result.usedBy}` : ''}</p>
              )}
            </div>
          )}
          <div>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>
              Liste des acheteurs ({filteredTickets.length}{searchQuery.trim() ? ` / ${tickets.length}` : ''})
            </h2>
            {tickets.length === 0 ? (
              <p className="text-soft">Aucun billet émis pour cet événement.</p>
            ) : filteredTickets.length === 0 ? (
              <p className="text-soft">Aucun acheteur ne correspond à cette recherche.</p>
            ) : (
              <div className="dash-table-wrap" style={{ maxHeight: 340, overflow: 'auto' }}>
                <table className="dash-table" style={{ minWidth: 560 }}>
                  <thead><tr><th>Participant</th><th>Type</th><th>Code</th><th>Statut</th></tr></thead>
                  <tbody>
                    {filteredTickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => void performScan(ticket.code)}>{ticket.buyerName}</button></td>
                        <td>{ticket.ticketTypeName}</td>
                        <td className="tabular-nums">{ticket.code}</td>
                        <td>{ticket.status === 'used'
                          ? `Utilisé${ticket.usedAt ? ` · ${new Date(ticket.usedAt).toLocaleString('fr-FR')}` : ''}`
                          : ticket.status === 'valid' ? 'Valide' : 'Annulé'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

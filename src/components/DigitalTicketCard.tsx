import React, { useState } from 'react';
import QRCode from 'qrcode';
import { apiFetch } from '../lib/api';
import { countryName, formatDateShort, statusLabel } from '../lib/format';
import { Icon } from './Icons';
import { QrCanvas } from './UiHelpers';

export interface DigitalTicketData {
  id: string;
  code: string;
  qrPayload: string;
  status: string;
  buyerName: string;
  buyerPhone: string;
  usedAt?: string | null;
  transferredToPhone?: string | null;
  eventTitle: string;
  eventSlug?: string;
  city: string;
  country: string;
  startsAt: string;
  coverImage: string;
  ticketTypeName: string;
  price?: number;
  currency?: string;
}

export const DigitalTicketCard: React.FC<{
  ticket: DigitalTicketData;
  siteName: string;
  onUpdated?: () => void;
}> = ({ ticket, siteName, onUpdated }) => {
  const [transferOpen, setTransferOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferMsg, setTransferMsg] = useState('');
  const [transferErr, setTransferErr] = useState('');

  const downloadPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 1180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top header band
    ctx.fillStyle = '#0A0C10';
    ctx.fillRect(0, 0, canvas.width, 280);

    ctx.fillStyle = '#8A4CF3';
    ctx.beginPath();
    ctx.roundRect(48, 44, 150, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 18px "Bricolage Grotesque", sans-serif';
    ctx.fillText(siteName, 68, 69);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px "Bricolage Grotesque", sans-serif';
    ctx.fillText(ticket.eventTitle.slice(0, 34), 48, 148);

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '500 22px "Bricolage Grotesque", sans-serif';
    ctx.fillText(`${ticket.city}, ${countryName(ticket.country)} · ${formatDateShort(ticket.startsAt)}`, 48, 198);

    // Category
    ctx.fillStyle = '#12151C';
    ctx.font = '700 26px "Bricolage Grotesque", sans-serif';
    ctx.fillText(ticket.ticketTypeName, 48, 348);

    ctx.fillStyle = '#5B6272';
    ctx.font = '500 20px "Bricolage Grotesque", sans-serif';
    ctx.fillText(`Détenteur : ${ticket.buyerName}`, 48, 392);
    ctx.fillText(`Téléphone : ${ticket.buyerPhone}`, 48, 428);

    // Dashed perforation
    ctx.strokeStyle = '#E3E6EC';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(40, 490);
    ctx.lineTo(720, 490);
    ctx.stroke();
    ctx.setLineDash([]);

    // QR Code
    const qrCanvas = await QRCode.toCanvas(ticket.qrPayload || ticket.code, {
      width: 340,
      margin: 1,
      color: { dark: '#0A0C10', light: '#FFFFFF' },
    });
    ctx.drawImage(qrCanvas, 210, 540, 340, 340);

    ctx.fillStyle = '#0A0C10';
    ctx.font = '800 32px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ticket.code, 380, 945);

    ctx.fillStyle = '#5B6272';
    ctx.font = '500 18px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Présentez ce QR code à l’entrée · Billet unique signé', 380, 995);

    const link = document.createElement('a');
    link.download = `billet-${ticket.code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferErr('');
    setTransferMsg('');
    setTransferLoading(true);
    try {
      await apiFetch(`/api/tickets/${ticket.code}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ newPhone, newName }),
      });
      setTransferMsg(`Billet transféré au ${newPhone}.`);
      setTransferOpen(false);
      onUpdated?.();
    } catch (err) {
      setTransferErr((err as Error).message);
    } finally {
      setTransferLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
      <article className="digital-ticket">
        <div style={{ position: 'relative', height: 170, backgroundColor: 'var(--ink)' }}>
          <img
            src={ticket.coverImage}
            alt={ticket.eventTitle}
            referrerPolicy="no-referrer"
            style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.55 }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              color: 'var(--paper)',
              background: 'linear-gradient(to top, rgba(10,12,16,0.92), rgba(10,12,16,0.2))',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="pill-badge pill-ink" style={{ border: '1px solid rgba(255,255,255,0.2)' }}>
                {siteName} Pass
              </span>
              <span
                className={`pill-badge ${
                  ticket.status === 'valid' ? 'pill-ok' : ticket.status === 'used' ? 'pill-warn' : 'pill-danger'
                }`}
              >
                {statusLabel(ticket.status)}
              </span>
            </div>
            <div>
              <h3 style={{ color: 'var(--paper)', fontSize: '1.35rem' }}>{ticket.eventTitle}</h3>
              <div style={{ fontSize: '0.84rem', opacity: 0.84, marginTop: 4 }}>
                {ticket.city}, {countryName(ticket.country)} · {formatDateShort(ticket.startsAt)}
              </div>
            </div>
          </div>
        </div>

        <div style={{ padding: '22px 24px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', fontWeight: 600 }}>Catégorie</div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{ticket.ticketTypeName}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', fontWeight: 600 }}>Titulaire</div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{ticket.buyerName}</div>
            </div>
          </div>
        </div>

        <div className="ticket-perforation" />

        <div
          style={{
            padding: '22px 24px 26px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <QrCanvas value={ticket.qrPayload || ticket.code} size={172} />
          <div className="tabular-nums" style={{ fontWeight: 800, fontSize: '1.2rem', letterSpacing: '0.04em' }}>
            {ticket.code}
          </div>
          <p className="text-soft" style={{ fontSize: '0.8rem', textAlign: 'center' }}>
            QR code signé cryptographiquement · Valable pour 1 entrée unique
          </p>
        </div>
      </article>

      {transferMsg && (
        <div className="pill-badge pill-ok" style={{ padding: '10px 18px' }}>
          {transferMsg}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={downloadPng}>
          <Icon name="download" size={16} /> Télécharger PNG
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
          Imprimer / PDF
        </button>
        {ticket.status === 'valid' && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTransferOpen((v) => !v)}>
            Transférer ce billet
          </button>
        )}
      </div>

      {transferOpen && (
        <form
          onSubmit={handleTransfer}
          className="vl-card"
          style={{ width: '100%', maxWidth: 400, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h4>Transférer à un proche</h4>
          {transferErr && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{transferErr}</div>}
          <div className="vl-field">
            <label className="vl-label">Nom du bénéficiaire</label>
            <input
              type="text"
              className="vl-input"
              placeholder="Ex: Moussa Diop"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="vl-field">
            <label className="vl-label">Numéro de téléphone</label>
            <input
              type="tel"
              required
              className="vl-input"
              placeholder="+225 07 00 00 00 00"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-dark btn-sm" disabled={transferLoading}>
            {transferLoading && <span className="btn-spinner" />}
            Confirmer le transfert
          </button>
        </form>
      )}
    </div>
  );
};

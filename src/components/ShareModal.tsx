import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Icon } from './Icons';

interface ShareModalProps {
  title: string;
  subtitle?: string;
  url: string;
  candidateInfo?: {
    name: string;
    number: string;
    category: string;
    eventTitle: string;
    photo: string;
  };
  siteName: string;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  title,
  subtitle,
  url,
  candidateInfo,
  siteName,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  const fullUrl = url.startsWith('http') ? url : `${typeof window !== 'undefined' ? window.location.origin : ''}${url}`;
  const shareMessage = candidateInfo
    ? `Votez pour ${candidateInfo.name} (N°${candidateInfo.number}) à ${candidateInfo.eventTitle} sur ${siteName} !`
    : `Découvrez ${title} sur ${siteName}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !candidateInfo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 720;
    const h = 900;
    canvas.width = w;
    canvas.height = h;

    // Strict palette background (#0A0C10)
    ctx.fillStyle = '#0A0C10';
    ctx.fillRect(0, 0, w, h);

    // Subtle accent band
    ctx.fillStyle = '#8A4CF3';
    ctx.fillRect(48, 48, 120, 6);

    // Site header
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 26px "Bricolage Grotesque", sans-serif';
    ctx.fillText(siteName, 48, 96);

    // Event title
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 22px "Bricolage Grotesque", sans-serif';
    ctx.fillText(candidateInfo.eventTitle.slice(0, 40), 48, 134);

    // Card surface
    ctx.fillStyle = '#151821';
    ctx.beginPath();
    ctx.roundRect(48, 170, w - 96, 470, 28);
    ctx.fill();

    // Candidate badge number
    ctx.fillStyle = '#8A4CF3';
    ctx.beginPath();
    ctx.roundRect(80, 206, 150, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Bricolage Grotesque", sans-serif';
    ctx.fillText(`Candidat ${candidateInfo.number}`, 100, 235);

    // Candidate name
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 46px "Bricolage Grotesque", sans-serif';
    ctx.fillText(candidateInfo.name.slice(0, 26), 80, 320);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 24px "Bricolage Grotesque", sans-serif';
    ctx.fillText(candidateInfo.category.slice(0, 36), 80, 364);

    // Call to action
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px "Bricolage Grotesque", sans-serif';
    ctx.fillText('VOTEZ POUR MOI', 80, 460);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '500 20px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Scannez le QR code ou ouvrez le lien ci-dessous', 80, 504);

    // Draw QR code inside white box
    QRCode.toCanvas(fullUrl, { width: 170, margin: 1, color: { dark: '#0A0C10', light: '#FFFFFF' } })
      .then((qrCanvas) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(w - 250, 675, 190, 190, 20);
        ctx.fill();
        ctx.drawImage(qrCanvas, w - 240, 685, 170, 170);
      })
      .catch(() => {});

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 18px "Bricolage Grotesque", sans-serif';
    ctx.fillText(fullUrl.replace(/^https?:\/\//, '').slice(0, 44), 48, 760);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 16px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Paiement Mobile Money sécurisé & résultats transparents', 48, 795);
  }, [candidateInfo, fullUrl, siteName]);

  const downloadCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `votez-${candidateInfo?.name.toLowerCase().replace(/\s+/g, '-') || 'carte'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return portalRoot ? createPortal(
    <div className="center-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="center-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div>
            <h3>Partager</h3>
            <p className="text-soft" style={{ marginTop: 4, fontSize: '0.92rem' }}>
              {subtitle || title}
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
          <a
            className="btn btn-primary btn-sm"
            href={`https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${fullUrl}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            WhatsApp
          </a>
          <a
            className="btn btn-secondary btn-sm"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Facebook
          </a>
          <a
            className="btn btn-secondary btn-sm"
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}&url=${encodeURIComponent(fullUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            X (Twitter)
          </a>
          <button type="button" className="btn btn-dark btn-sm" onClick={copyLink}>
            {copied ? 'Lien copié !' : 'Copier le lien'}
          </button>
        </div>

        <div
          style={{
            marginTop: 18,
            padding: '12px 16px',
            borderRadius: 16,
            backgroundColor: 'var(--mist)',
            border: '1px solid var(--line)',
            fontSize: '0.85rem',
            wordBreak: 'break-all',
          }}
        >
          {fullUrl}
        </div>

        {candidateInfo && (
          <div style={{ marginTop: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>Visuel prêt à publier</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={downloadCard}>
                <Icon name="download" size={16} /> Télécharger (PNG)
              </button>
            </div>
            <canvas
              ref={canvasRef}
              style={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 18, backgroundColor: '#0A0C10' }}
            />
          </div>
        )}
      </div>
    </div>,
    portalRoot,
  ) : null;
};

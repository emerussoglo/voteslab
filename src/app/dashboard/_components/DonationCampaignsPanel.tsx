'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { formatDateShort, formatMoney, statusLabel } from '../../../lib/format';
import { downloadPdfReport } from '../../../lib/pdf-export';
import { uploadPublicImage } from '../../../lib/upload';
import { CommissionSimulator } from '../../../components/CommissionSimulator';
import { VOTE_COMMISSION_PERCENT, TICKET_COMMISSION_PERCENT, DONATION_COMMISSION_PERCENT } from '../../../../lib/constants';

interface DonationCampaign {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover_image: string;
  status: string;
  currency: string;
  goal_amount: number | null;
  suggested_amounts_json: string;
  allow_custom_amount: number;
  gross_amount: number;
  payment_fees: number;
  donor_count: number;
}

interface DonationEntry {
  id: string;
  event_id: string;
  campaign_title: string;
  donor_name: string;
  donor_phone: string;
  donor_email: string;
  anonymous: number;
  amount: number;
  currency: string;
  created_at: string;
}

interface DonationData {
  campaigns: DonationCampaign[];
  donations: DonationEntry[];
  commissionPercent: number;
}

const EMPTY_DATA: DonationData = { campaigns: [], donations: [], commissionPercent: 8 };

export const DonationCampaignsPanel: React.FC<{ navigate: (path: string) => void; kycVerified: boolean }> = ({ navigate, kycVerified }) => {
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [goalAmount, setGoalAmount] = useState('');
  const [suggestedAmounts, setSuggestedAmounts] = useState('500, 1000, 5000, 10000');
  const [allowCustomAmount, setAllowCustomAmount] = useState(true);

  const refresh = useCallback(() => apiFetch<DonationData>('/api/dashboard/donations').then(setData), []);

  useEffect(() => {
    let active = true;
    apiFetch<DonationData>('/api/dashboard/donations')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Impossible de charger les campagnes de dons.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible') void refresh().catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Impossible d’actualiser les campagnes.');
      });
    };
    const timer = window.setInterval(update, 10_000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);

  const submitCampaign = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/dashboard/donations', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          coverImage,
          goalAmount: goalAmount || null,
          suggestedAmounts: suggestedAmounts.split(',').map((amount) => Number(amount.trim())).filter(Number.isFinite),
          allowCustomAmount,
        }),
      });
      setTitle('');
      setDescription('');
      setCoverImage('');
      setGoalAmount('');
      setNotice('Brouillon créé. Vous pouvez le soumettre à l’administration pour validation.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La campagne n’a pas pu être créée.');
    } finally {
      setSaving(false);
    }
  };

  const performAction = async (campaignId: string, action: 'submit' | 'close') => {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/dashboard/donations/${encodeURIComponent(campaignId)}/${action}`, { method: 'POST' });
      setNotice(action === 'submit' ? 'Campagne soumise pour validation.' : 'Campagne clôturée.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cette action a échoué.');
    }
  };

  const exportDonors = (campaign: DonationCampaign) => {
    const rows = data.donations
      .filter((donation) => donation.event_id === campaign.id)
      .map((donation) => [
        donation.anonymous ? 'Anonyme' : donation.donor_name,
        formatMoney(Number(donation.amount), donation.currency),
        formatDateShort(donation.created_at),
      ]);
    const afterFees = Math.max(0, Number(campaign.gross_amount) - Number(campaign.payment_fees));
    const commission = Math.round(afterFees * data.commissionPercent / 100);
    downloadPdfReport({
      filename: `dons-${campaign.slug}.pdf`,
      title: `Relevé des dons — ${campaign.title}`,
      columns: ['Donateur', 'Montant', 'Date'],
      rows,
      summary: [
        { label: 'Montant encaissé', value: formatMoney(Number(campaign.gross_amount), campaign.currency) },
        { label: `Commission VotesLab (${data.commissionPercent} %)`, value: formatMoney(commission, campaign.currency) },
        { label: 'Revenu net estimé', value: formatMoney(Math.max(0, afterFees - commission), campaign.currency) },
      ],
    });
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {error && <div role="alert" className="dash-card" style={{ color: 'var(--danger)' }}>{error}</div>}
      {notice && <div role="status" className="dash-card" style={{ color: 'var(--ok)' }}>{notice}</div>}

      {!kycVerified ? (
        <section className="dash-card" role="alert" style={{ padding: 24 }}>
          <h2>Vérifiez votre identité d’abord</h2>
          <p className="text-soft" style={{ marginTop: 8 }}>Un KYC approuvé est nécessaire pour créer ou soumettre une campagne de dons.</p>
          <button type="button" className="btn btn-dark" style={{ marginTop: 16 }} onClick={() => navigate('/dashboard/identite')}>Vérifier mon identité</button>
        </section>
      ) : (
      <form className="dash-card" onSubmit={submitCampaign} style={{ display: 'grid', gap: 14 }}>
        <div>
          <div className="dash-eyebrow">Collecte solidaire</div>
          <h2>Créer une campagne de dons</h2>
          <p className="text-soft" style={{ marginTop: 6 }}>La campagne reste en brouillon jusqu’à sa soumission et sa validation par l’administration.</p>
        </div>
        <label className="vl-field">
          <span className="vl-label">Titre</span>
          <input className="vl-input" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="vl-field">
          <span className="vl-label">Description</span>
          <textarea className="vl-input" required minLength={10} maxLength={3000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <div className="vl-field">
          <label className="vl-label" htmlFor="donation-cover">Image de couverture</label>
          <input
            id="donation-cover"
            className="vl-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setSaving(true);
              setError('');
              try {
                const uploaded = await uploadPublicImage(file);
                setCoverImage(uploaded.url || '');
                if (!uploaded.url) throw new Error('Le stockage n’a pas renvoyé de lien public.');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'L’image n’a pas pu être envoyée.');
              } finally {
                setSaving(false);
              }
            }}
          />
          {coverImage && <img src={coverImage} alt="Couverture de la campagne" style={{ width: 160, aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 10, marginTop: 8 }} />}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <label className="vl-field">
            <span className="vl-label">Objectif (FCFA, facultatif)</span>
            <input className="vl-input" type="number" min={1} value={goalAmount} onChange={(event) => setGoalAmount(event.target.value)} />
          </label>
          <label className="vl-field">
            <span className="vl-label">Montants suggérés (séparés par des virgules)</span>
            <input className="vl-input" value={suggestedAmounts} onChange={(event) => setSuggestedAmounts(event.target.value)} />
          </label>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <input type="checkbox" checked={allowCustomAmount} onChange={(event) => setAllowCustomAmount(event.target.checked)} />
          Autoriser un montant libre
        </label>
        <div className="dash-card" style={{ padding: 14 }}>
          <h3>Estimer mes revenus</h3>
          <CommissionSimulator compact initialTab="donation" rates={{ vote: VOTE_COMMISSION_PERCENT, ticket: TICKET_COMMISSION_PERCENT, donation: DONATION_COMMISSION_PERCENT }} />
        </div>
        <button type="submit" className="btn btn-dark" disabled={saving || !coverImage}>
          {saving ? 'Enregistrement…' : 'Créer le brouillon'}
        </button>
      </form>
      )}

      <section className="dash-card">
        <div className="dash-section-heading">
          <div><div className="dash-eyebrow">Mes campagnes</div><h2>Campagnes et dons / cagnottes reçus</h2></div>
          <span className="pill-badge">{data.campaigns.length} campagne{data.campaigns.length === 1 ? '' : 's'}</span>
        </div>
        {loading ? <p className="text-soft">Chargement des campagnes…</p> : data.campaigns.length === 0 ? (
          <p className="text-soft" style={{ marginTop: 14 }}>Aucune campagne créée pour le moment.</p>
        ) : (
          <div style={{ display: 'grid', gap: 14, marginTop: 16 }}>
            {data.campaigns.map((campaign) => {
              const gross = Number(campaign.gross_amount);
              const afterFees = Math.max(0, gross - Number(campaign.payment_fees));
              const commission = Math.round(afterFees * data.commissionPercent / 100);
              const publicPath = `/don/${campaign.slug}`;
              const campaignDonations = data.donations.filter((donation) => donation.event_id === campaign.id);
              const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
                const date = new Date();
                date.setDate(date.getDate() - (6 - index));
                const day = date.toISOString().slice(0, 10);
                const total = campaignDonations
                  .filter((donation) => donation.created_at.slice(0, 10) === day)
                  .reduce((sum, donation) => sum + Number(donation.amount), 0);
                return { day, label: date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), total };
              });
              const dailyMaximum = Math.max(1, ...lastSevenDays.map((item) => item.total));
              return (
                <article key={campaign.id} className="dash-card" style={{ padding: 16, display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div><h3>{campaign.title}</h3><p className="text-soft">{statusLabel(campaign.status)}</p></div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {campaign.status === 'draft' || campaign.status === 'rejected' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void performAction(campaign.id, 'submit')}>Soumettre à l’administration</button>
                      ) : null}
                      {campaign.status === 'live' || campaign.status === 'upcoming' ? (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void performAction(campaign.id, 'close')}>Clôturer</button>
                      ) : null}
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(publicPath)}>Voir la page</button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/dashboard/dons/${campaign.id}`)}>Gérer</button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => exportDonors(campaign)}>Exporter PDF</button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                    <div><small>Montant encaissé</small><div><strong>{formatMoney(gross, campaign.currency)}</strong></div></div>
                    <div><small>Commission VotesLab ({data.commissionPercent} %)</small><div><strong>{formatMoney(commission, campaign.currency)}</strong></div></div>
                    <div><small>Revenu net estimé</small><div><strong>{formatMoney(Math.max(0, afterFees - commission), campaign.currency)}</strong></div></div>
                    <div><small>Donateurs</small><div><strong>{Number(campaign.donor_count)}</strong></div></div>
                  </div>
                  <div className="dash-card" style={{ padding: 14 }}>
                    <strong>Dons par jour · 7 derniers jours</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 96, marginTop: 12 }}>
                      {lastSevenDays.map((day) => (
                        <div key={day.day} title={`${day.label} : ${formatMoney(day.total, campaign.currency)}`} style={{ display: 'grid', gridTemplateRows: '1fr auto', alignItems: 'end', height: '100%', textAlign: 'center', gap: 6 }}>
                          <div style={{ height: `${Math.max(6, Math.round(day.total / dailyMaximum * 100))}%`, width: '100%', borderRadius: '6px 6px 2px 2px', background: '#8069a6' }} />
                          <small className="text-soft">{day.label}</small>
                        </div>
                      ))}
                    </div>
                    {campaignDonations.slice(0, 3).map((donation) => (
                      <div key={donation.id} className="text-soft" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 8, fontSize: '0.8rem' }}>
                        <span>{donation.anonymous ? 'Anonyme' : donation.donor_name}</span>
                        <span>{formatMoney(Number(donation.amount), donation.currency)} · {formatDateShort(donation.created_at)}</span>
                      </div>
                    ))}
                  </div>
                  {campaign.status === 'live' && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(new URL(publicPath, window.location.origin).toString())
                            .then(() => setNotice('Lien de campagne copié.'))
                            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Impossible de copier le lien.'));
                        }}
                      >Copier le lien</button>
                      <a className="btn btn-secondary btn-sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(new URL(publicPath, window.location.origin).toString())}`}>Partager sur WhatsApp</a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="dash-card">
        <div className="dash-section-heading"><div><div className="dash-eyebrow">Historique</div><h2>Derniers dons</h2></div></div>
        {data.donations.length === 0 ? <p className="text-soft" style={{ marginTop: 14 }}>Les dons confirmés apparaîtront ici.</p> : (
          <div style={{ overflowX: 'auto', marginTop: 14 }}>
            <table className="dash-table">
              <thead><tr><th>Campagne</th><th>Donateur</th><th>Montant</th><th>Date</th></tr></thead>
              <tbody>{data.donations.map((donation) => (
                <tr key={donation.id}>
                  <td>{donation.campaign_title}</td>
                  <td>{donation.anonymous ? 'Anonyme' : donation.donor_name}</td>
                  <td>{formatMoney(Number(donation.amount), donation.currency)}</td>
                  <td>{formatDateShort(donation.created_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../../../lib/api';
import { formatDateShort, formatMoney, statusLabel } from '../../../../lib/format';

type Campaign = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover_image: string;
  status: string;
  currency: string;
  goal_amount: number | null;
  gross_amount: number;
  payment_fees: number;
  donor_count: number;
};
type Donation = {
  id: string;
  event_id: string;
  donor_name: string;
  anonymous: number;
  amount: number;
  currency: string;
  created_at: string;
};

export default function DonationManagePage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ? (Array.isArray(params.id) ? params.id[0] : params.id) : '';
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [commissionPercent, setCommissionPercent] = useState(8);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    apiFetch<{ campaigns: Campaign[]; donations: Donation[]; commissionPercent: number }>('/api/dashboard/donations')
      .then((data) => {
        setCampaign(data.campaigns.find((item) => item.id === id) || null);
        setDonations(data.donations.filter((item) => item.event_id === id));
        setCommissionPercent(data.commissionPercent);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Impossible de charger la cagnotte.'))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading) return <main className="admin-page"><p>Chargement…</p></main>;
  if (!campaign) return <main className="admin-page"><p role="alert">{error || 'Cagnotte introuvable.'}</p></main>;
  const gross = Number(campaign.gross_amount || 0);
  const afterFees = Math.max(0, gross - Number(campaign.payment_fees || 0));
  const commission = Math.round(afterFees * commissionPercent / 100);
  const net = Math.max(0, afterFees - commission);
  const goal = Number(campaign.goal_amount || 0);
  const progress = goal > 0 ? Math.min(100, Math.round(gross / goal * 100)) : 0;
  const publicUrl = typeof window === 'undefined' ? `/don/${campaign.slug}` : new URL(`/don/${campaign.slug}`, window.location.origin).toString();
  return (
    <main className="admin-page">
      <section className="admin-panel">
        <p className="admin-eyebrow">Gestion de cagnotte</p>
        <h1>{campaign.title}</h1>
        <p>{statusLabel(campaign.status)}</p>
        <p><a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></p>
        <button type="button" className="btn btn-secondary" onClick={() => void navigator.clipboard.writeText(publicUrl)}>Partager</button>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginTop: 20 }}>
          <div><small>Collecté</small><strong>{formatMoney(gross, campaign.currency)}</strong></div>
          <div><small>Objectif</small><strong>{goal ? formatMoney(goal, campaign.currency) : 'Aucun'}</strong></div>
          <div><small>Commission {commissionPercent} %</small><strong>{formatMoney(commission, campaign.currency)}</strong></div>
          <div><small>Revenu net</small><strong>{formatMoney(net, campaign.currency)}</strong></div>
          <div><small>Donateurs</small><strong>{Number(campaign.donor_count)}</strong></div>
        </div>
        <div style={{ height: 10, background: '#eee', borderRadius: 99, marginTop: 16 }}>
          <div style={{ width: `${progress}%`, height: '100%', background: '#8069a6', borderRadius: 99 }} />
        </div>
        <h2 style={{ marginTop: 28 }}>Dons</h2>
        {donations.length === 0 ? <p>Aucun don confirmé.</p> : donations.map((donation) => (
          <div key={donation.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid #eee' }}>
            <span>{donation.anonymous ? 'Anonyme' : donation.donor_name}</span>
            <span>{formatMoney(Number(donation.amount), donation.currency)} · {formatDateShort(donation.created_at)}</span>
          </div>
        ))}
      </section>
    </main>
  );
}

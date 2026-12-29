'use client';

import React, { useState } from 'react';
import { getCommission, type CommissionRates } from '../lib/pricing';

type Tab = 'ticket' | 'vote' | 'donation';

export const CommissionSimulator: React.FC<{
  rates: CommissionRates;
  compact?: boolean;
  initialTab?: Tab;
}> = ({ rates, compact = false, initialTab = 'ticket' }) => {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [price, setPrice] = useState(initialTab === 'ticket' ? 10000 : initialTab === 'vote' ? 500 : 100000);
  const [quantity, setQuantity] = useState(initialTab === 'donation' ? 1 : 100);

  const changeTab = (next: Tab) => {
    setTab(next);
    setPrice(next === 'ticket' ? 10000 : next === 'vote' ? 500 : 100000);
    setQuantity(next === 'donation' ? 1 : 100);
  };

  const rate = tab === 'ticket' ? rates.ticket : tab === 'vote' ? rates.vote : rates.donation;
  const gross = tab === 'donation' ? price : price * quantity;
  const commission = getCommission(gross, rate);
  const net = Math.max(0, gross - commission);
  const format = (value: number) => new Intl.NumberFormat('fr-FR').format(value) + ' F';

  return (
    <div className={compact ? 'commission-simulator compact' : 'commission-simulator'}>
      <div className="commission-tabs" role="tablist" aria-label="Type de simulation">
        <button type="button" className={tab === 'ticket' ? 'is-active' : ''} onClick={() => changeTab('ticket')}>Billetterie</button>
        <button type="button" className={tab === 'vote' ? 'is-active' : ''} onClick={() => changeTab('vote')}>Votes</button>
        <button type="button" className={tab === 'donation' ? 'is-active' : ''} onClick={() => changeTab('donation')}>Dons-Cagnottes</button>
      </div>

      <div className="commission-fields">
        <label className="vl-field">
          <span className="vl-label">{tab === 'ticket' ? 'Prix du billet' : tab === 'vote' ? 'Prix du vote' : 'Montant total collecté'}</span>
          <input className="vl-input" type="number" min="0" step="1" value={price} onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))} />
        </label>
        {tab !== 'donation' && (
          <label className="vl-field">
            <span className="vl-label">{tab === 'ticket' ? 'Nombre de billets' : 'Nombre de votes'}</span>
            <input className="vl-input" type="number" min="0" step="1" value={quantity} onChange={(e) => setQuantity(Math.max(0, Number(e.target.value) || 0))} />
          </label>
        )}
      </div>

      {tab === 'ticket' && (
        <div className="quick-amounts" aria-label="Prix rapides">
          {[2000, 5000, 10000, 25000].map((amount) => (
            <button type="button" key={amount} onClick={() => setPrice(amount)}>{new Intl.NumberFormat('fr-FR').format(amount)} F</button>
          ))}
        </div>
      )}

      <div className="commission-result" aria-live="polite">
        <div><span>Recettes</span><strong>{format(gross)}</strong></div>
        <div><span>Commission ({rate} %)</span><strong>{format(commission)}</strong></div>
        <div className="commission-net"><span>Vous recevez</span><strong>{format(net)}</strong></div>
      </div>
      <p className="commission-disclaimer">Estimation hors frais éventuels du moyen de paiement.</p>
    </div>
  );
};

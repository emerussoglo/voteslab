'use client';

import React from 'react';
import type { AppConfig } from '../components/PublicLayout';
import { INTERNATIONAL_METHODS, PAYMENT_COUNTRIES } from '../lib/paymentCountries';

export const CoveragePage: React.FC<{ config: AppConfig; navigate: (path: string) => void }> = ({ config, navigate }) => (
  <div>
    <section className="vl-page-hero">
      <div className="container">
        <div className="vl-page-hero-inner" style={{ maxWidth: 760 }}>
          <h1>Pays et moyens de paiement</h1>
          <p className="text-on-ink-soft">
            Les pays et moyens ci-dessous viennent de la liste SasPay utilisée par VotesLab.
          </p>
        </div>
      </div>
    </section>
    <section className="section section-paper">
      <div className="container">
        <div className="payment-country-grid">
          {PAYMENT_COUNTRIES.map((country) => (
            <article className="payment-country-card" key={country.code}>
              <div className="payment-country-name"><span aria-hidden="true">{country.flag}</span><strong>{country.name}</strong></div>
              <p>{country.methods.join(' · ')}</p>
            </article>
          ))}
        </div>
        <p className="international-methods"><strong>International :</strong> {INTERNATIONAL_METHODS.join(' · ')}</p>
        <div style={{ textAlign: 'center', marginTop: 28 }}>
          <button type="button" className="btn btn-dark" onClick={() => navigate('/tarifs')}>Voir les tarifs</button>
        </div>
      </div>
    </section>
  </div>
);

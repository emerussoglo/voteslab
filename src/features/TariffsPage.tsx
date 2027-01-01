'use client';

import React from 'react';
import { CommissionSimulator } from '../components/CommissionSimulator';
import { VOTE_COMMISSION_PERCENT, TICKET_COMMISSION_PERCENT, DONATION_COMMISSION_PERCENT } from '../../lib/constants';
import { usePublicRuntime } from '@/hooks/usePublicRuntime';
import { PAYMENT_COUNTRIES } from '../lib/paymentCountries';

export const TariffsPage: React.FC = () => {
  const runtime = usePublicRuntime();
  const rates = { vote: VOTE_COMMISSION_PERCENT, ticket: TICKET_COMMISSION_PERCENT, donation: DONATION_COMMISSION_PERCENT };
  const cards = [
    { title: 'Votes', percent: rates.vote, kept: 100 - rates.vote, example: '100 voix à 500 F', exampleAmount: '50 000 F', commission: '5 000 F', net: '45 000 F', included: ['Création et publication', 'Suivi des votes en direct', 'Paiements et rapports'] },
    { title: 'Billetteries', percent: rates.ticket, kept: 100 - rates.ticket, example: 'Un billet à 10 000 F', exampleAmount: '10 000 F', commission: '800 F', net: '9 200 F', included: ['Billets numériques QR', 'Gestion des places', 'Scan à l’entrée'] },
    { title: 'Dons / Cagnottes', percent: rates.donation, kept: 100 - rates.donation, example: '1 collecte de 100 000 F', exampleAmount: '100 000 F', commission: '8 000 F', net: '92 000 F', included: ['Page de collecte', 'Suivi des contributions', 'Historique des dons'] },
  ];

  return (
    <div>
      <section className="vl-page-hero">
        <div className="container">
          <div className="vl-page-hero-inner" style={{ maxWidth: 760 }}>
            <p className="about-statement-muted" style={{ fontWeight: 700, color: '#9F8AFB' }}>Tarifs VotesLab</p>
            <h1>Aucun abonnement. Une commission seulement sur ce que vous encaissez.</h1>
            <p className="text-on-ink-soft">Créer un compte et un événement est gratuit.</p>
          </div>
        </div>
      </section>

      <section className="section section-paper">
        <div className="container">
          <div className="tariff-cards">
            {cards.map((card) => (
              <article className="tariff-card" key={card.title}>
                <div className="tariff-card-head">
                  <h2>{card.title}</h2>
                  <strong>{card.percent} %</strong>
                </div>
                <p className="tariff-kept">Vous gardez <strong>{card.kept} %</strong></p>
                <div className="tariff-example">
                  <span>{card.example}</span>
                  <div><small>Commission</small><strong>{card.commission}</strong></div>
                  <div><small>Pour vous</small><strong>{card.net}</strong></div>
                </div>
                <ul>{card.included.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            ))}
          </div>

          <p className="tariff-withdrawal">
            La commission est prélevée uniquement au moment du retrait, une fois l&apos;événement, le vote ou la collecte terminés.
          </p>

          <div className="tariff-simulator-wrap">
            <div className="section-header-center">
              <p className="dash-eyebrow">Estimation en direct</p>
              <h2>Simulez vos revenus</h2>
            </div>
            <CommissionSimulator rates={rates} />
          </div>

          <section className="payment-countries-section">
            <div className="section-header-center">
              <p className="dash-eyebrow">Pays et moyens de paiement</p>
              <h2>Pays et moyens de paiement acceptés</h2>
            </div>
            <div style={{ textAlign: 'center' }}>
              <a href="/couverture" className="btn btn-dark" onClick={(e) => { e.preventDefault(); runtime.navigate('/couverture'); }}>
                Voir les pays couverts
              </a>
            </div>
            <div className="payment-country-grid" style={{ marginTop: 24 }}>
              {PAYMENT_COUNTRIES.map((country) => (
                <article className="payment-country-card" key={country.code}>
                  <div className="payment-country-name"><span aria-hidden="true">{country.flag}</span><strong>{country.name}</strong></div>
                  <p>{country.methods.join(' · ')}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="tariff-faq">
            <h2>Questions sur les tarifs</h2>
            {[
              ['Y a-t-il un abonnement ?', 'Non. Aucun abonnement n’est requis : vous payez uniquement une commission lors du retrait.'],
              ['Quand la commission est-elle prélevée ?', 'Uniquement au moment du retrait, une fois l’événement, le vote ou la collecte terminés.'],
              ['Comment suis-je payé ?', 'Après validation de votre demande de retrait, le paiement est effectué selon le moyen renseigné dans votre compte.'],
              ['Quels moyens de paiement ?', 'Les moyens disponibles dépendent du pays. Consultez la liste ci-dessus pour connaître les options proposées.'],
              ['Puis-je simuler mes revenus ?', 'Oui. Utilisez le simulateur ci-dessus pour estimer les recettes, la commission et le montant net.'],
            ].map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>

          <div className="tariff-cta">
            <h2>Prêt à organiser votre prochaine campagne ?</h2>
            <button type="button" className="btn btn-dark" onClick={() => runtime.navigate('/inscription')}>
              Créer mon compte organisateur
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

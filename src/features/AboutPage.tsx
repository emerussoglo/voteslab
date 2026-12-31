import React from 'react';
import type { AppConfig } from '../components/PublicLayout';
import { TEAM_MEMBERS } from '../lib/team';

export const AboutPage: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
}> = ({ config, navigate }) => {
  return (
    <div>
      {/* 1. Dark Hero with Editorial Intro + 4-Photo Bento Collage */}
      <section className="vl-page-hero" style={{ paddingBottom: 'clamp(2.8rem, 6vw, 4.5rem)' }}>
        <div className="container">
          <div className="vl-page-hero-inner" style={{ maxWidth: 680 }}>
            <h1>VotesLab, une plateforme simple pour vos événements</h1>
            <p className="text-on-ink-soft" style={{ fontSize: '0.98rem', maxWidth: 560, lineHeight: 1.6 }}>
              {config.siteName} aide les organisateurs à créer des concours avec vote en ligne, des billetteries avec billets QR
              et des collectes de dons ou cagnottes. Le public partage un lien, paie par Mobile Money ou carte et reçoit une confirmation.
            </p>
            <button
              type="button"
              className="btn btn-light"
              style={{ marginTop: 6 }}
              onClick={() => navigate('/contact')}
            >
              Nous contacter
            </button>
          </div>

        </div>
      </section>

      {/* 2. White Section — Two-Tone Editorial Statement + Mission Split */}
      <section className="section section-paper">
        <div className="container">
          <div style={{ paddingTop: 12, paddingBottom: 'clamp(3rem, 6vw, 5rem)' }}>
            <p className="about-statement">
              {config.siteName} rassemble les votes, les billets QR et les dons dans un seul outil.{' '}
              <span className="about-statement-muted">
                Organisateurs et participants suivent les informations utiles depuis des pages simples.
              </span>
            </p>
          </div>

          <div className="about-mission-grid">
            <div>
              <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', marginBottom: 16, lineHeight: 1.15 }}>
                Notre mission : rendre les événements faciles à organiser et accessibles
              </h2>
              <p className="text-soft" style={{ fontSize: '0.95rem', lineHeight: 1.65, marginBottom: 14 }}>
                {config.siteName} existe pour aider les organisations à lancer leurs événements sans outil compliqué.
                Nous réunissons la création, le paiement, la confirmation et le suivi.
              </p>
              <p className="text-soft" style={{ fontSize: '0.95rem', lineHeight: 1.65 }}>
                Notre ambition est de faciliter la participation, la transparence et la gestion des recettes pour les organisateurs.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* 3. Dark Section — Credibility & 3 Pillars */}
      <section className="section section-ink">
        <div className="container" style={{ maxWidth: 960 }}>
          <div className="about-principles-top">
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.4rem)', color: '#FFFFFF', lineHeight: 1.15 }}>
              Trois engagements simples
            </h2>
            <p className="text-on-ink-soft" style={{ fontSize: '0.94rem', lineHeight: 1.6 }}>
              {config.siteName} construit ses outils autour de trois principes simples :
            </p>
          </div>

          <div className="about-principles-grid">
            <div>
              <h3 style={{ fontSize: '1.08rem', color: '#FFFFFF', marginBottom: 10 }}>
                La confiance dès la conception
              </h3>
              <p className="text-on-ink-soft" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                La confirmation des paiements repose sur une notification signée. Les organisateurs peuvent être vérifiés.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: '1.08rem', color: '#FFFFFF', marginBottom: 10 }}>
                L&apos;excellence opérationnelle
              </h3>
              <p className="text-on-ink-soft" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                Un tableau de bord réunit les votes, les billets et les dons.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: '1.08rem', color: '#FFFFFF', marginBottom: 10 }}>
                L&apos;accès à grande échelle
              </h3>
              <p className="text-on-ink-soft" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                Mobile Money ou carte, selon les pays couverts, pour participer depuis un téléphone ou un ordinateur.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. White Bottom CTA with Overlapping Team Portraits */}
      <section className="section section-paper">
        <div className="container">
          <div style={{ maxWidth: 720, margin: '0 auto 38px', textAlign: 'center' }}>
            <p className="dash-eyebrow">Notre équipe</p>
            <h2 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.7rem)', lineHeight: 1.12 }}>Les personnes derrière VotesLab</h2>
          </div>
          <div className="team-grid">
            {TEAM_MEMBERS.map((member) => (
              <article className="team-card" key={member.name}>
                <img
                  src={member.photo}
                  alt={member.name}
                  onError={(event) => { event.currentTarget.src = '/team/avatar.svg'; }}
                />
                <div>
                  <h3>{member.name}</h3>
                  <p>{member.role}</p>
                  {member.networkUrl && (
                    <a href={member.networkUrl} target="_blank" rel="noopener noreferrer">Voir le profil</a>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div
            style={{
              maxWidth: 540,
              margin: '38px auto 0',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <h2 style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.7rem)', lineHeight: 1.12 }}>
              Une question sur VotesLab ?
            </h2>

            <p className="text-soft" style={{ fontSize: '0.94rem', lineHeight: 1.6, maxWidth: 460 }}>
              Écrivez-nous pour une question sur les votes, la billetterie, les cagnottes ou votre compte.
            </p>

            <button
              type="button"
              className="btn btn-dark"
              style={{ marginTop: 6 }}
              onClick={() => navigate('/contact')}
            >
              Nous contacter <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

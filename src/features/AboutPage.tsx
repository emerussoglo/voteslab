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
            <h1>Une infrastructure de vote moderne pour l&apos;Afrique</h1>
            <p className="text-on-ink-soft" style={{ fontSize: '0.98rem', maxWidth: 560, lineHeight: 1.6 }}>
              {config.siteName} est la plateforme de vote électronique et de billetterie de référence en Afrique, conçue
              pour les événements modernes qui exigent des expériences sécurisées, transparentes et accessibles. Nous
              accompagnons les organisateurs, les nominés et le public en Afrique de l&apos;Ouest, centrale et dans la
              diaspora avec un vote en ligne, Mobile Money et billetterie QR fluide.
            </p>
            <button
              type="button"
              className="btn btn-light"
              style={{ marginTop: 6 }}
              onClick={() => navigate('/contact')}
            >
              Contacter l&apos;équipe commerciale
            </button>
          </div>

          <div className="about-collage">
            <div className="about-collage-item">
              <img
                src="/src/assets/images/about_team_meeting_1796506599133.jpg"
                alt="Équipe produit et opérations en réunion"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="about-collage-item">
              <img
                src="/src/assets/images/about_team_tablet_1796506599509.jpg"
                alt="Ingénieurs analysant les résultats en direct sur tablette"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="about-collage-stack">
              <div className="about-collage-item">
                <img
                  src="/src/assets/images/event_tech_summit_1796410278121.jpg"
                  alt="Conférence et cérémonie événementielle en Afrique"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="about-collage-item">
                <img
                  src="/src/assets/images/about_mission_laptop_1796506599683.jpg"
                  alt="Collaboration technique sur ordinateur portable"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. White Section — Two-Tone Editorial Statement + Mission Split */}
      <section className="section section-paper">
        <div className="container">
          <div style={{ paddingTop: 12, paddingBottom: 'clamp(3rem, 6vw, 5rem)' }}>
            <p className="about-statement">
              Des concours de beauté et cérémonies de récompenses aux campagnes médias, écoles, clubs et expériences en
              direct, {config.siteName} fait compter chaque vote et chaque voix grâce à une technologie de niveau
              professionnel, pensée pour la confiance, la participation, la montée en charge et la maîtrise financière.{' '}
              <span className="about-statement-muted">
                Nous proposons également le suivi en direct, la billetterie numérique QR et les dons-cagnottes, avec des paiements Mobile Money et cartes selon les pays.
              </span>
            </p>
          </div>

          <div className="about-mission-grid">
            <div>
              <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', marginBottom: 16, lineHeight: 1.15 }}>
                Notre mission : rendre le vote simple, fiable et accessible à tous
              </h2>
              <p className="text-soft" style={{ fontSize: '0.95rem', lineHeight: 1.65, marginBottom: 14 }}>
                {config.siteName} existe pour aider les organisations à proposer des expériences de vote dignes de
                confiance. Nous associons une conception produit intuitive, des paiements Mobile Money et cartes
                pratiques, des systèmes attentifs à la fraude et une visibilité en temps réel, afin que les
                organisateurs gèrent le vote sereinement et que le public participe sans friction.
              </p>
              <p className="text-soft" style={{ fontSize: '0.95rem', lineHeight: 1.65 }}>
                Notre ambition est d&apos;élever le niveau du vote numérique, de la billetterie et des collectes en Afrique en
                facilitant la participation, en renforçant la transparence et en offrant aux organisateurs
                d&apos;événements une plateforme qui soutient l&apos;engagement, les revenus et la fiabilité
                opérationnelle à chaque étape du parcours.
              </p>
            </div>

            <div style={{ borderRadius: 24, overflow: 'hidden', border: '1px solid var(--line)' }}>
              <img
                src="/src/assets/images/about_mission_laptop_1796506599683.jpg"
                alt="Équipe vérifiant les statistiques de vote en direct"
                style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }}
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Dark Section — Credibility & 3 Pillars */}
      <section className="section section-ink">
        <div className="container" style={{ maxWidth: 960 }}>
          <div className="about-principles-top">
            <h2 style={{ fontSize: 'clamp(1.75rem, 3vw, 2.4rem)', color: '#FFFFFF', lineHeight: 1.15 }}>
              Une plateforme de vote conçue pour la crédibilité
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
                Nous misons sur la transparence, la confirmation par webhook signé, la traçabilité et la confiance dans
                chaque expérience de vote et de billetterie.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: '1.08rem', color: '#FFFFFF', marginBottom: 10 }}>
                L&apos;excellence opérationnelle
              </h3>
              <p className="text-on-ink-soft" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                Nous aidons les organisateurs à mener des campagnes de vote, des ventes de billets et des collectes grâce à un tableau de bord et des outils de suivi.
              </p>
            </div>

            <div>
              <h3 style={{ fontSize: '1.08rem', color: '#FFFFFF', marginBottom: 10 }}>
                L&apos;accès à grande échelle
              </h3>
              <p className="text-on-ink-soft" style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                Nous élargissons la participation grâce au Mobile Money local et aux cartes internationales, pour que
                davantage de personnes puissent voter, où qu&apos;elles soient.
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
              Construisez l&apos;avenir du vote avec nous
            </h2>

            <p className="text-soft" style={{ fontSize: '0.94rem', lineHeight: 1.6, maxWidth: 460 }}>
              Nous bâtissons la prochaine génération d&apos;infrastructures de vote fiables pour l&apos;Afrique. Si la
              qualité produit, la fiabilité, l&apos;accessibilité et une technologie qui a du sens vous tiennent à
              cœur, écrivez-nous.
            </p>

            <button
              type="button"
              className="btn btn-dark"
              style={{ marginTop: 6 }}
              onClick={() => navigate('/contact')}
            >
              Écrivez-nous <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

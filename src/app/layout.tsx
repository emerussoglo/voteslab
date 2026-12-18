
import type { Metadata } from 'next';
import './global.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://voteslab.com'),

  title: {
    default: 'VotesLab — Vote en ligne et billetterie numérique',
    template: '%s | VotesLab',
  },

  description:
    'VotesLab est une plateforme numérique dédiée à l’organisation de votes en ligne, de concours, d’élections et à la gestion de billetterie. Organisez vos événements, mobilisez votre communauté et gérez vos votes en toute simplicité.',

  applicationName: 'VotesLab',
  icons: {
    icon: '/img/loginvoteslab.jpeg',
    shortcut: '/img/loginvoteslab.jpeg',
    apple: '/img/loginvoteslab.jpeg',
  },

  keywords: [
    'VotesLab',
    'vote en ligne',
    'vote numérique',
    'billetterie en ligne',
    'organisation de concours',
    'élections numériques',
    'plateforme de vote',
    'billetterie événementielle',
    'Afrique',
  ],

  openGraph: {
    title: 'VotesLab — Vote en ligne et billetterie numérique',
    description:
      'Organisez vos votes, concours et événements avec une plateforme numérique simple, moderne et accessible.',
    siteName: 'VotesLab',
    locale: 'fr_FR',
    type: 'website',
  },

  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

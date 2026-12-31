
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { getActiveSession } from '../../server/session.ts';
import { SessionProvider, type CookieChoice } from '../components/SessionContext';
import { GlobalCookieConsent } from '../components/GlobalCookieConsent';
import './global.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com'),

  title: {
    default: 'VotesLab — Votes, billetterie et dons-cagnottes',
    template: '%s | VotesLab',
  },

  description:
    'VotesLab aide à organiser des votes en ligne, vendre des billets numériques et lancer des dons ou cagnottes. Publiez vos campagnes et suivez les contributions depuis un tableau de bord.',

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
    'dons',
    'cagnottes',
    'Afrique',
  ],

  openGraph: {
    title: 'VotesLab — Votes, billetterie et dons-cagnottes',
    description:
      'Organisez vos votes, concours et événements avec une plateforme numérique simple, moderne et accessible.',
    siteName: 'VotesLab',
    locale: 'fr_FR',
    type: 'website',
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com',
    images: [{ url: `${process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com'}/assets/share/voteslab-share-1200x630.png`, width: 1200, height: 630, alt: 'VotesLab' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'VotesLab — Votes, billetterie et dons-cagnottes',
    description: 'Organisez des votes, vendez des billets QR ou lancez une cagnotte.',
    images: [`${process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com'}/assets/share/voteslab-share-1200x630.png`],
  },
  alternates: {
    canonical: process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com',
  },

  robots: {
    index: true,
    follow: true,
  },
};

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const session = await getActiveSession(cookieStore.get('vl_session')?.value);
  const consent = cookieStore.get('voteslab_cookie_consent')?.value;
  const initialCookieChoice: CookieChoice | null =
    consent === 'accepted' || consent === 'rejected' || consent === 'custom' ? consent : null;
  const dashboardHref = session
    ? session.role === 'super_admin'
      ? '/admin'
      : session.role === 'user'
        ? '/dashboard/scanner'
        : '/dashboard'
    : null;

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
      <body>
        <SessionProvider initialDashboardHref={dashboardHref} initialCookieChoice={initialCookieChoice}>
          {children}
          <GlobalCookieConsent />
        </SessionProvider>
      </body>
    </html>
  );
}

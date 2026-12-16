import type { Metadata } from 'next';
import './global.css';

export const metadata: Metadata = {
  title: 'VotesLab — Vote en ligne & Billetterie',
  description: 'Plateforme africaine de vote en ligne et de billetterie numérique.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
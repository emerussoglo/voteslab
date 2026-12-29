import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tarifs',
  description: 'Aucun abonnement : 10 % sur les votes, 8 % sur la billetterie et les dons-cagnottes.',
  openGraph: {
    title: 'Tarifs VotesLab',
    description: 'Une commission uniquement sur vos encaissements, prélevée au moment du retrait.',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('FAQ VotesLab', 'Réponses sur les votes, billets QR, cagnottes, compte, KYC et paiements.', '/faq');
export default function Layout({ children }: { children: ReactNode }) { return children; }

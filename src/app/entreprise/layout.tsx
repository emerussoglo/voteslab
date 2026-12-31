import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('À propos de VotesLab', 'VotesLab réunit votes en ligne, billetterie QR et cagnottes.', '/entreprise');
export default function Layout({ children }: { children: ReactNode }) { return children; }

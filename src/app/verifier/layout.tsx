import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Vérifier un billet', 'Vérifiez un billet QR VotesLab.', '/verifier');
export default function Layout({ children }: { children: ReactNode }) { return children; }

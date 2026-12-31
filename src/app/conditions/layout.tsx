import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Conditions générales', 'Conditions d’utilisation de VotesLab.', '/conditions');
export default function Layout({ children }: { children: ReactNode }) { return children; }

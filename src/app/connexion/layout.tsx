import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Connexion', 'Connectez-vous à votre compte VotesLab.', '/connexion');
export default function Layout({ children }: { children: ReactNode }) { return children; }

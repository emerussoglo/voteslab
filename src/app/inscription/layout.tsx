import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Inscription', 'Créez votre compte organisateur VotesLab.', '/inscription');
export default function Layout({ children }: { children: ReactNode }) { return children; }

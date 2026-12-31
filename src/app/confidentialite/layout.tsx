import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Confidentialité', 'Politique de confidentialité de VotesLab.', '/confidentialite');
export default function Layout({ children }: { children: ReactNode }) { return children; }

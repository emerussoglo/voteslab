import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Événements VotesLab', 'Découvrez les votes, billetteries et cagnottes publiés.', '/evenements');
export default function Layout({ children }: { children: ReactNode }) { return children; }

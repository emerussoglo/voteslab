import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Contact VotesLab', 'Contactez VotesLab pour un vote, une billetterie, une cagnotte ou votre compte.', '/contact');
export default function Layout({ children }: { children: ReactNode }) { return children; }

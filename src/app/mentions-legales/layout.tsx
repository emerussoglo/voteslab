import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Mentions légales', 'Mentions légales de VotesLab.', '/mentions-legales');
export default function Layout({ children }: { children: ReactNode }) { return children; }

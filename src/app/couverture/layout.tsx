import type { ReactNode } from 'react';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata('Couverture et paiements', 'Pays et moyens Mobile Money ou carte disponibles via SasPay.', '/couverture');
export default function Layout({ children }: { children: ReactNode }) { return children; }

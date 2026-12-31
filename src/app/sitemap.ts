import type { MetadataRoute } from 'next';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://voteslab.com').replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['', '/evenements', '/entreprise', '/couverture', '/tarifs', '/faq', '/contact', '/connexion', '/inscription', '/verifier', '/conditions', '/confidentialite', '/mentions-legales'];
  return paths.map((path) => ({ url: `${siteUrl}${path}`, lastModified: new Date(), changeFrequency: path === '' ? 'weekly' : 'monthly', priority: path === '' ? 1 : 0.7 }));
}

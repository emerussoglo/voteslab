# VotesLab — Plateforme de vote en ligne & billetterie

VotesLab est une plateforme complète de vote en ligne et de billetterie numérique conçue pour les concours, cérémonies d'awards, festivals et conférences en Afrique de l'Ouest et centrale.

## Architecture & Choix techniques

- **Framework** : Next.js 16 App Router avec TypeScript (`src/app`) sur le port `3000`.
- **Backend & API** : Routeur Express partagé entre le serveur local et la route API Next.js `src/pages/api/[...path].ts`, également exécutée sur Vercel.
- **Base de données** : Turso / libSQL via `@libsql/client` pour les requêtes (`server/db.ts`) et Drizzle pour le schéma (`server/db/schema.ts`). Les plans requis sont initialisés sans créer de comptes ni d'événements de démonstration.
- **Médias** : Cloudflare R2 est réservé au stockage des images et fichiers. Le flux d’envoi R2 n’est pas encore activé.
- **Design System (CSS brut pur)** : Aucun Tailwind CSS. Les styles publics sont dans `src/app/global.css`; ceux des espaces Dashboard sont dans `src/app/layout.css`. Polices **Bricolage Grotesque** et **Plus Jakarta Sans**, palette (`#0A0C10`, `#FFFFFF`, `#F5F6F8`, `#2F5BFF`), boutons pilules et responsive mobile-first.
- **Nom configurable (`SITE_NAME`)** : Modifiable via `.env` (`SITE_NAME` / `NEXT_PUBLIC_SITE_NAME`) ou depuis les Réglages généraux du Super Admin.

## Installation & Démarrage

1. Installer les dépendances depuis le lockfile :
   ```bash
   npm ci
   ```
2. Renseigner `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et `SESSION_SECRET` (au moins 32 caractères) dans `.env` ou `.env.local`. Le secret de session doit rester identique entre redémarrages.
3. Pousser le schéma Drizzle complet et créer les plans requis :
   ```bash
   npm run db:migrate
   ```
   Les migrations préservent les lignes déjà présentes dans la base.
4. Lancer la plateforme. Sans ces variables, le serveur s’arrête avec une erreur explicite :
   ```bash
   npm run dev
   ```
5. Ouvrir `http://localhost:3000`. Lors du premier lancement sans compte super administrateur, ouvrir `/connexion` pour activer le compte initial. Les organisateurs peuvent s'inscrire à `/inscription`; la session est ouverte après création et le dashboard protégé est accessible à `/dashboard`. Le super administrateur accède à `/dashboard/admin`.
6. Vérifier/compiler :
   ```bash
   npm test
   npm run lint
   npm run build
   npm start
   ```

## Déploiement sur Vercel

- Utiliser le preset Next.js et définir `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et `SESSION_SECRET` (au moins 32 caractères) dans les variables du projet, pour chaque environnement concerné (Preview et Production). Ne pas générer un nouveau secret de session à chaque déploiement.
- Le schéma doit être poussé sur Turso avant le déploiement avec `npm run db:migrate`; le build Vercel ne modifie pas la base.
- Après déploiement, vérifier `https://<domaine>/api/health`. Une réponse `{"status":"ok","database":"connected"}` confirme que l’API et Turso sont accessibles.

## Paiements Mobile Money & Webhooks

- L'interface `PaymentProvider` (`server/paymentProvider.ts`) abstrait les agrégateurs (FedaPay, KkiaPay, CinetPay) et inclut un `SandboxPaymentProvider`.
- **Aucune validation côté navigateur** : un vote ou un billet n'est crédité qu'à réception d'un webhook signé par HMAC (`POST /api/webhooks/payment`), avec idempotence stricte (`idempotency_key` et transition atomique `pending -> paid`).
- Le montant de chaque commande est intégralement recalculé côté serveur.
- En cas d'échec, le votant peut relancer ou changer d'opérateur (`POST /api/orders/:id/retry`) sans perdre sa sélection.

## Sécurité & Contrôle d'entrée

- Mots de passe hachés par `scrypt` avec sel aléatoire et cookies de session `HttpOnly` signés par HMAC-SHA256.
- Protection CSRF par vérification `Origin` / en-tête personnalisé sur les mutations authentifiées.
- Billets numériques dotés d'un QR code signé côté serveur (`VLQR:CODE:SIGNATURE`). Un second scan à l'entrée (`POST /api/dashboard/tickets/scan`) est refusé avec l'horodatage exact du premier passage.
- Les plans et commissions ne sont jamais exposés sur les routes publiques : ils sont uniquement accessibles dans le dashboard organisateur (`/dashboard`) et l'espace super admin (`/admin`).

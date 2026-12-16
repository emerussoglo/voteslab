# VotesLab — Plateforme de vote en ligne & billetterie

VotesLab est une plateforme complète de vote en ligne et de billetterie numérique conçue pour les concours, cérémonies d'awards, festivals et conférences en Afrique de l'Ouest et centrale.

## Architecture & Choix techniques

- **Framework** : Next.js 16 App Router avec TypeScript (`src/app`) sur le port `3000`.
- **Backend & API** : Routeurs Express compatibles servis par le serveur Next.js personnalisé pendant la migration complète des 56 opérations API.
- **Base de données** : Turso / libSQL via `@libsql/client` (`server/db.ts`). Sans configuration distante, l'application démarre automatiquement avec une base locale `file:voteslab.db` et injecte 6 événements africains réalistes, leurs catégories, candidats, packs de votes, billets et journaux financiers.
- **Design System (CSS brut pur)** : Aucun Tailwind CSS. Les styles publics sont dans `src/app/global.css`; ceux des espaces Dashboard sont dans `src/app/layout.css`. Polices **Bricolage Grotesque** et **Plus Jakarta Sans**, palette (`#0A0C10`, `#FFFFFF`, `#F5F6F8`, `#2F5BFF`), boutons pilules et responsive mobile-first.
- **Nom configurable (`SITE_NAME`)** : Modifiable via `.env` (`SITE_NAME` / `NEXT_PUBLIC_SITE_NAME`) ou depuis les Réglages généraux du Super Admin.

## Installation & Démarrage

1. Installer les dépendances depuis le lockfile :
   ```bash
   npm ci
   ```
2. (Optionnel) Copier `.env.example` vers `.env` et renseigner `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et vos clés secrètes.
3. Lancer la plateforme avec une seule commande :
   ```bash
   npm run dev
   ```
4. Ouvrir `http://localhost:3000`. Lors du premier lancement sans compte super administrateur, ouvrir `/connexion` pour activer le compte initial. Le super administrateur accède à `/admin`; les organisateurs peuvent s'inscrire à `/inscription`, puis ouvrir `/dashboard`.
5. Vérifier/compiler :
   ```bash
   npm test
   npm run lint
   npm run build
   npm start
   ```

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

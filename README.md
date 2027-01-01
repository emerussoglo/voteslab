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
3. Ajouter au schéma Turso uniquement les tables, colonnes et index manquants :
   ```bash
   npm run db:migrate
   ```
   Le script est idempotent, affiche chaque instruction DDL appliquée et ne supprime ni ne met à jour de ligne métier. Pour une base distante, définissez explicitement `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` vers la cible souhaitée avant de lancer la commande.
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
- Le schéma doit être à jour sur Turso avant le déploiement avec `npm run db:migrate`; le build Vercel ne modifie pas la base. Au démarrage, l’API journalise les tables/colonnes manquantes et rappelle cette commande.
- Après déploiement, vérifier `https://<domaine>/api/health`. Une réponse `{"status":"ok","database":"connected"}` confirme que l’API et Turso sont accessibles.

## Paiements Mobile Money & Webhooks

- L'interface `PaymentProvider` (`server/paymentProvider.ts`) abstrait les agrégateurs (FedaPay, KkiaPay, CinetPay) et inclut un `SandboxPaymentProvider`.
- **Aucune validation côté navigateur** : un vote ou un billet n'est crédité qu'à réception d'un webhook signé par HMAC (`POST /api/webhooks/payment`), avec idempotence stricte (`idempotency_key` et transition atomique `pending -> paid`).
- Le montant de chaque commande est intégralement recalculé côté serveur.
- En cas d'échec, le votant peut relancer le paiement (`POST /api/orders/:id/retry`) sans perdre sa sélection.

### SasPay

- Sans `SASPAY_SECRET_KEY`, VotesLab conserve le simulateur existant. Avec une clé `sk_test_` ou `sk_live_`, les paiements sont créés côté serveur et le client est redirigé vers `checkout_url`. Le formulaire VotesLab ne demande ni pays, ni réseau, ni numéro de paiement : le client choisit son pays et son moyen sur le checkout SasPay. Le téléphone collecté par VotesLab est facultatif. La clé secrète n'est jamais envoyée au navigateur.
- Configurer dans les variables d'environnement (localement dans `.env.local`, jamais dans Git) :
  ```dotenv
  SASPAY_SECRET_KEY=sk_test_...
  SASPAY_WEBHOOK_SECRET=...
  NEXT_PUBLIC_SITE_URL=https://votre-domaine-public
  VOTE_MIN_AMOUNT=500
  CRON_SECRET=...
  ```
  `NEXT_PUBLIC_SITE_URL` doit être l'URL HTTPS publique du site ou du tunnel local. Le mode test/live est déduit du préfixe de la clé; l'administration affiche `MODE TEST` uniquement avec une clé `sk_test_`, sans révéler la clé.
- Dans le tableau de bord SasPay de l'environnement utilisé, créer un webhook vers `https://votre-domaine-public/api/webhooks/saspay`, activer les événements de transaction `transaction.success` et `transaction.failed`, puis renseigner sa clé de signature. Pour un webhook live, utilisez `SASPAY_WEBHOOK_SECRET_LIVE`; pour le webhook test/sandbox, `SASPAY_WEBHOOK_SECRET_TEST`; `SASPAY_WEBHOOK_SECRET` reste accepté en secours. Utiliser une clé API avec le scope d'encaissement (PAYIN ou BOTH).
- **Passage en live** : dans l'environnement Production de Vercel, remplacer `SASPAY_SECRET_KEY` par la clé `sk_live_...` et renseigner `SASPAY_WEBHOOK_SECRET_LIVE` avec le secret du webhook live. Configurer dans le dashboard SasPay live le callback HTTPS `/api/webhooks/saspay` avec les événements `transaction.success` et `transaction.failed`, puis redéployer. Les API et checkout live sont sélectionnés automatiquement par le préfixe de la clé; `NEXT_PUBLIC_SITE_URL` et `CRON_SECRET` ne changent pas si le domaine et le cron restent identiques. Vérifier que l'admin affiche `mode live` et ne montre plus `MODE TEST`. Les simulateurs webhook et commandes sandbox sont refusés avec une clé live; valider ensuite avec une transaction live réelle de faible montant et son webhook signé.
- Calculs de référence : la commission VotesLab est appliquée au montant débité par le client (`charged`) : 12 % pour les votes, 8 % pour les billets et les dons. Les frais SasPay restent séparés dans le ledger. Le revenu organisateur est `net_amount SasPay - commission VotesLab`. Ainsi, en mode `ADD_ON`, la commission porte sur montant demandé + frais SasPay; en mode `DEDUCTED`, elle porte sur le montant débité documenté par SasPay. Les retraits ne prélèvent pas une deuxième commission : l'admin règle le montant depuis le tableau de bord SasPay et enregistre sa référence dans VotesLab.
- La route `/api/cron/saspay-reconcile` exige `Authorization: Bearer <CRON_SECRET>`. Vercel l'appelle une fois par jour (03:00 UTC) ; le rattrapage est aussi déclenché lors de la consultation d'une commande, du retour de paiement et des statistiques organisateur/admin. Seules les commandes en attente depuis plus de cinq minutes sont éligibles, et chaque commande est vérifiée au plus une fois toutes les cinq minutes.
- Si la création d'une commande indique que `payment_provider` manque, sauvegarder la base puis exécuter `npm run db:migrate` dans un environnement dont `TURSO_DATABASE_URL` et `TURSO_AUTH_TOKEN` pointent explicitement vers la base voulue. Pour une migration de production, valider l'URL cible et effectuer une sauvegarde avant exécution; ce script applique également les autres migrations déjà prévues dans `server/migrate.ts`.
- Pour conserver un passage toutes les 10 minutes sans plan Vercel Pro, le workflow GitHub Actions `.github/workflows/reconcile.yml` appelle cette route. Dans le dépôt GitHub, créer `CRON_SECRET` (la même valeur que dans les variables Vercel) et `SITE_URL` (l'URL de base du site, sans chemin, par exemple `https://voteslab.vercel.app`) dans **Settings → Secrets and variables → Actions → New repository secret**. Le workflow peut aussi être lancé manuellement.

#### Tester la sandbox et les webhooks en local

1. Définir la clé `sk_test_`, le secret du webhook et `NEXT_PUBLIC_SITE_URL` avec une URL publique HTTPS de tunnel, puis lancer `npm run dev`.
2. Ouvrir un tunnel HTTPS vers le port 3000 (par exemple `ngrok http 3000` ou `cloudflared tunnel --url http://localhost:3000`). Utiliser l'URL obtenue à la fois pour `NEXT_PUBLIC_SITE_URL` et pour l'URL de callback SasPay : `<URL-du-tunnel>/api/webhooks/saspay`.
3. Dans le tableau de bord SasPay sandbox, configurer le webhook et son secret de signature comme ci-dessus. Les webhooks ne peuvent atteindre `localhost` directement; le tunnel doit rester actif pendant les essais.
4. Depuis le navigateur, effectuer séparément un achat de votes, un achat de billet et un don. Le site doit ouvrir le checkout SasPay; choisir un mode test proposé sur cette page, puis vérifier le résultat et l'état de `/paiement/retour?commande=...`. En sandbox, le dernier chiffre du numéro de téléphone ou de la carte simulée détermine le résultat : `0` succès, `1` échec, `2` solde insuffisant, `9` attente. Utiliser un numéro de test complet plausible, pas une suite de zéros. Voir le [guide officiel SasPay sandbox](https://docs.saspay.me/sandbox). La page de retour interroge le serveur; elle ne confirme jamais le paiement sur la base de la redirection seule.
5. Dans le tableau de bord SasPay sandbox, déclencher `webhook.test` pour vérifier la livraison (VotesLab répond HTTP 200 et ignore cet événement sans toucher aux commandes). Pour tester le traitement réel, effectuer un checkout test réussi/échoué et contrôler les événements `transaction.success`/`transaction.failed` dans l'historique de livraison.
6. Tester la signature invalide avec un webhook dont la signature est incorrecte (attendu : HTTP 403), puis rejouer un même événement depuis l'outil de livraison/réessai du tableau de bord SasPay (attendu : HTTP 200 sans deuxième vote, billet ou don).
7. Pour le rattrapage, laisser une commande en attente plus de cinq minutes, puis appeler localement `GET http://localhost:3000/api/cron/saspay-reconcile` avec l'en-tête `Authorization: Bearer <CRON_SECRET>`. La commande doit être confirmée, échouée ou expirée selon le statut vérifié côté SasPay.

## Sécurité & Contrôle d'entrée

- Mots de passe hachés par `scrypt` avec sel aléatoire et cookies de session `HttpOnly` signés par HMAC-SHA256.
- Protection CSRF par vérification `Origin` / en-tête personnalisé sur les mutations authentifiées.
- Billets numériques dotés d'un QR code signé côté serveur (`VLQR:CODE:SIGNATURE`). Un second scan à l'entrée (`POST /api/dashboard/tickets/scan`) est refusé avec l'horodatage exact du premier passage.
- Les plans et commissions ne sont jamais exposés sur les routes publiques : ils sont uniquement accessibles dans le dashboard organisateur (`/dashboard`) et l'espace super admin (`/admin`).

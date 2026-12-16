# Migration Inventory

## Source and target

- Source: React 19 + Vite 8 SPA + Express 4 API
- Target: Next.js 16.5.2 App Router + TypeScript
- Package: `C:\Users\hp\Documents\PROJETS\voteslabs`
- Source entry points: `src/main.tsx`, `src/App.tsx`
- Backend entry: `server.ts`, `server/routes.ts`

## Exact source units

| Family | Count | Evidence |
|---|---:|---|
| React page components | 15 | `src/pages/*.tsx` |
| Shared components | 11 | `src/components/*.tsx` |
| TypeScript utility modules | 3 | `src/lib/*.ts` |
| Express API route registrations | 56 | `router.get/post/put/delete` in `server/routes.ts` |
| CSS source files | 5 | `src/index.css` plus 4 files under `src/styles` |
| Static image assets | 12 | `src/assets/images/*` |

## Routes

- Public: `/`, `/entreprise`, `/couverture`, `/evenements`, `/verifier`, `/billet/[code]`, `/faq`, `/contact`, `/mentions-legales`, `/conditions`, `/confidentialite`, `/connexion`, `/inscription`, `/organisateur/[id]`, `/e/[slug]`, `/e/[slug]/billets`, `/e/[slug]/c/[candidateSlug]`
- Dashboards: `/dashboard`, `/dashboard/creer`, `/admin`
- API: `/api/*` (56 registered Express operations)

## Integrations

- Turso/libSQL local or remote database
- HMAC session, ticket and webhook secrets
- Mobile Money sandbox payment provider
- QR code generation and validation
- Local and remote image URLs
- Google Gemini package present in dependencies; verify usage separately

## Baseline

- Runtime: Node 22.15.1, npm 10.9.2
- Source has no package lock; only `bun.lock` is present and Bun is unavailable.
- Initial `npm install` failed with peer conflict: Vite 8.4.4 requires esbuild 0.27/0.28, while root package pins esbuild 0.25.
- Dependency repair: removed the unused direct `esbuild` pin and ran a normal `npm install`; no forced/legacy resolution was used.
- Baseline status: **repaired-source-diagnostic**. The repaired source tree is used for baseline evidence.
- Production build: `npm run build` succeeded; Vite emitted 72 modules and 750.73 kB main bundle with a non-blocking chunk-size warning.
- Runtime probe: source server started on port 3000. `/`, `/evenements`, `/e/abidjan-music-awards-2026`, `/connexion`, `/dashboard`, and `/admin` returned HTTP 200. `/api/config` returned the site name, 6 active countries and legal metadata.

## Contract changes

| Contract | Source value | Target value | Why required | Alternatives considered | Validation evidence | Approval status |
|---|---|---|---|---|---|---|
| Development/start command | `tsx server.ts` plus Vite middleware | Next.js dev server/Next custom server | Target App Router | Vite HMR retained alongside Next was rejected | Pending | unapproved |
| Build command | `vite build` | `next build` | Remove Vite architecture | No alternative | Pending | unapproved |
| Runtime floor | Existing no declared Node engine | Node 20.9+ for Next.js | Next.js requirement | Older Next.js rejected by latest stable requirement | Pending | unapproved |
| CSS organization | 5 CSS files | exactly `global.css` and `layout.css` | User-mandated structure | No additional CSS files | Pending | unapproved |
| Backend | Express mounted at `/api` | Preserve API behavior through Next custom-server integration or Route Handlers | Full-stack Next.js target | Custom Express server is compatibility-only; Route Handlers preferred | Pending | unapproved |

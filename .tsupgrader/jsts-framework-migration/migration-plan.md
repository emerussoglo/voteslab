# Migration Plan

## Work items

1. **Foundation** - Replace Vite/Express startup with Next.js App Router while preserving the in-place package.
   - Source evidence: `package.json`, `vite.config.ts`, `server.ts`
   - Target: `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`
   - Dependencies: none
   - Validation: install, type-check, build
   - Status: done

2. **Shared infrastructure** - Merge database, crypto, payment and API logic into Next-compatible server modules.
   - Source evidence: `server/*.ts`
   - Target: `src/lib/server/*.ts` and Route Handlers
   - Dependencies: foundation
   - Validation: API probes
   - Status: done (API behavior preserved through the Next.js custom server boundary)

3. **Public routes** - Migrate all 15 public page families and dynamic event/ticket routes.
   - Source evidence: `src/pages/*.tsx`
   - Target: `src/app/*/page.tsx`
   - Dependencies: foundation, shared infrastructure
   - Validation: route rendering and browser flows
   - Status: done

4. **Dashboard routes** - Migrate organizer and super-admin dashboards.
   - Source evidence: `src/pages/OrganizerDashboard.tsx`, `src/pages/SuperAdminDashboard.tsx`
   - Target: `src/app/dashboard`, `src/app/admin`
   - Dependencies: public routes, API
   - Validation: authenticated API and UI flows
   - Status: done

5. **CSS cutover** - Convert 5 source CSS files into exactly `src/app/global.css` and `src/app/layout.css`.
   - Source evidence: `src/styles/*.css`, `src/index.css`
   - Target: two App Router layout imports
   - Dependencies: foundation
   - Validation: build and responsive review
   - Status: done

6. **Cross-cutting** - Metadata, loading/error states, 404, assets, environment variables, redirects and clean scripts.
   - Dependencies: all route families
   - Validation: build and runtime probes
   - Status: done

7. **Cutover** - Remove Vite, Express SPA middleware, old entry points and unused CSS/Tailwind dependencies.
   - Dependencies: target runtime validation
   - Validation: clean install/build/start
   - Status: done

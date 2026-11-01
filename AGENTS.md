# AGENTS.md

## Commands

- `npm run dev` / `npm run build` (to `dist/`) / `npm run preview` / `npm run lint` (oxlint, `rules-of-hooks` + `only-export-components` only)
- No test suite, no typecheck (plain JS). Verify changes with `npm run build` + `npm run lint`
- Vite bakes env vars at build time, so rebuild/restart after changing `.env`

## Stack

React 19 SPA, plain JavaScript/JSX (no TypeScript), React Router 7, Zustand 5 — **no Tailwind**; styling is hand-written CSS (`src/index.css`, `src/styles/`, plus the small UI kit in `src/ui/*.css`). Deployed on Vercel (`vercel.json` rewrites all paths to `index.html`).

## API

- Talks to `../BigBakeBatter-backend` (Express + Mongo) — base URL from `VITE_API_BASE_URL` (`.env.example`, default `http://localhost:5050/api`); `VITE_STOREFRONT_URL` is only used for the "Storefront" links.
- `services/api.js` unwraps the `{ data }` envelope, holds a module-level bearer token, and turns zod `details` (`{ field: [msgs] }`) into a readable one-liner — pages just display `err.message`
- **401 anywhere triggers a global sign-out** via `setUnauthorizedHandler` (`services/api.js` + `store/authStore.js`). A request that may legitimately 401 (e.g. wrong current password in `changePassword`) must use `fetch` directly, not `api.*`, or it will log the admin out
- Storefront note: the storefront and admin repos circulate PRs between three sibling repos (`<storefront>`, `<this repo>`, `<backend repo>`); APIs are shared

## Auth & permissions

- Token in `localStorage` as `bbb_admin_token`; only accounts with `role: 'admin'` are accepted (checked client-side and by the backend `restrictTo('admin')`)
- `authStore.changePassword` stores the fresh token the API returns — the backend signs out other sessions on password change

## Structure

- `src/nav.js` drives the sidebar; pages live flat in `src/pages/`. Overlays (Modal, ToastStack, DataTable, Pagination, ImageField, IconPicker) live in `src/components/common/`; a small reusable UI kit sits in `src/ui/` (see `src/ui/README.md`)
- `ResourceManager` backs the simple CRUD screens (categories, flavours, occasions, add-ons, announcements…)

## Cross-repo contracts

- Uploaded images are stored as relative `/uploads/...` paths on the backend host — display via `resolveImg` (`src/utils/media.js`); upload endpoint is `POST /api/uploads` (admin-only, multipart field `image`)
- Cart/order pricing happens only on the backend: the admin never sends prices, only ids/weights/qtys
- Storefront fallback copy (`BigBakeBatter/src/data/siteDefaults.js`) is generated from the backend's `src/content/sections.js` registry via `scripts/sync-site-defaults.mjs` (run in the backend repo) — the "Website content" screen edits whatever that registry declares

## Gotchas

- `.env` is committed only as `.env.example`; local `.env` holds real URLs
- The dev storefront + admin need the backend API running on port 5050; `CORS_ORIGINS` in backend `.env` must include both frontends' origins (empty in dev = open CORS; in prod an empty list blocks every browser)

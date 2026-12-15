# eProcurement

eProcurement is a TypeScript monorepo with two independently deployed packages:

- `apps/web` - Next.js 16 web application published as `@eprocurement/web`. Serves both the internal staff UI and the vendor-facing portal.
- `apps/api` - Express API published as `@eprocurement/api`.

There is intentionally **no root `package.json`** and no npm workspace. Each app owns its
dependencies and its own lockfile, so installs and builds run per app.

## Requirements

- Node.js 22 (see `.node-version`)
- PostgreSQL, for the API

## Setup

```bash
# API
cd apps/api
npm ci
cp .env.example .env   # then fill in DATABASE_URL and JWT_KEY

# Web
cd apps/web
npm ci
```

Do not run a single install from the repository root - there is no `package.json` there.

## Commands

Run these from inside `apps/api` or `apps/web`:

| Command | `apps/api` (Express) | `apps/web` (Next.js) |
| --- | --- | --- |
| `npm run dev` | `tsx watch src/server.ts`, port 5000 | `next dev -p 6006` |
| `npm run build` | `tsc -p tsconfig.json` | `next build` |
| `npm start` | `node dist/server.js` | `next start` |
| `npm run typecheck` | `tsc --noEmit` | `tsc --noEmit` |
| `npm run lint` | - | `eslint src` |

## Environment

**API** (`apps/api/.env`):

- `PORT` - Defaults to `5000`.
- `CORS_ALLOWED_ORIGINS` - Comma-separated frontend origins, for example `http://localhost:6006`.
- `DATABASE_URL` - PostgreSQL connection string. Required.
- `JWT_KEY` - JWT signing key. Required.
- `JWT_ISSUER` - Defaults to `nis-eproc-identity`.
- `JWT_AUDIENCE` - Defaults to `nis-eproc-clients`.
- `JWT_DURATION_MINUTES` - Defaults to `1440`.

**Web** (`apps/web`):

- `NEXT_PUBLIC_API_URL` - API base URL, for example `http://localhost:5000`. Read by `apiClient.ts` and `permissionService.ts`.
- `NEXT_PUBLIC_APP_BASE_PATH` - Set only when serving the app from a subpath.
- `NEXT_PUBLIC_SITE_URL` - Absolute site URL used for SEO metadata.

`NEXT_PUBLIC_*` values are inlined into the bundle at build time, so changing one requires a rebuild.

## Repository layout

- `apps/api` - Express API source, `Dockerfile`, and `README.md`.
- `apps/web` - Next.js source, `render.yaml`, and `README.md`.
- `database_schema/` - `tables/`, `migrations/`, `stored_procedures/`, `fixes/`, `scripts/`, and `seed/` SQL.
- `design notes/` - Architecture, compliance, module, proposal, and UI/UX documents, plus Mermaid diagrams.

## Deployment

Each service deploys on its own. There is no root `render.yaml`.

- `eprocurement-api` - Docker service built from `apps/api/Dockerfile`. Exposes `/health`.
- `eprocurement-web` - Node service defined in `apps/web/render.yaml`, built with `npm ci && npm run build` and started with `npm run start`.

See `apps/api/README.md` and `apps/web/README.md` for service-specific detail.

The legacy .NET backend is not part of this repository. It is gitignored under `Backend/` and
retained only as local reference while business logic is ported to `apps/api`.

## CI

`.github/workflows/keep-alive.yml` pings the deployed API every three minutes to keep the
free-tier instance awake. It is unrelated to tests or builds.

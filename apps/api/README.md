# eProcurement API

TypeScript Express API for eProcurement.

## Local

```bash
npm ci
cp .env.example .env   # then fill in DATABASE_URL and JWT_KEY
npm run dev
```

The API defaults to `http://localhost:5000`. `GET /health` reports status and database
connectivity.

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Run with live reload via `tsx watch`. |
| `npm run build` | Compile to `dist/`. |
| `npm start` | Run the compiled `dist/server.js`. |
| `npm run typecheck` | Type-check without emitting. |

Run these from `apps/api`. There is no root `package.json` in this repository.

## Environment

- `PORT` - API port. Defaults to `5000`.
- `CORS_ALLOWED_ORIGINS` - Comma-separated frontend origins, for example `http://localhost:6006`.
- `DATABASE_URL` - PostgreSQL connection string. Required.
- `JWT_KEY` - JWT signing key. Required.
- `JWT_ISSUER` - Defaults to `nis-eproc-identity`.
- `JWT_AUDIENCE` - Defaults to `nis-eproc-clients`.
- `JWT_DURATION_MINUTES` - Defaults to `1440`.

## Deploy

There is no root `render.yaml` in this repository. This service deploys as a Docker service
built from `Dockerfile` in this directory, exposing `/health`.

Create the Render service from the repository root with:

- Runtime: `docker`
- Dockerfile path: `apps/api/Dockerfile`

Set `CORS_ALLOWED_ORIGINS`, `DATABASE_URL`, and `JWT_KEY` as environment variables.

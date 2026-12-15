# Frontend (Nigeria Immigration Service)

This directory hosts the combined vendor-facing and internal user interfaces for the Nigeria Immigration Service (NIS).

It is a Next.js 16 (React 19 + TypeScript) application providing:

-   Departmental Dashboards
-   Procurement Requisition
-   Requisition Tracking
-   Procurement Planning
-   Tender Creation and Management
-   Bid Opening and Evaluation
-   Approval Workflows
-   Contract Management
-   Audit and Compliance Monitoring
-   User and Role Management

... and other internal administrative tasks as outlined in the project documentation, plus the vendor-facing portal.

## Local

```bash
npm ci
npm run dev
```

The dev server runs on `http://localhost:6006`. Set `NEXT_PUBLIC_API_URL` to your API base URL,
for example `http://localhost:5000`.

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server on port 6006. |
| `npm run build` | Production build. |
| `npm start` | Serve the production build. |
| `npm run lint` | ESLint over `src`. |
| `npm run typecheck` | Type-check without emitting. |

Run these from `apps/web`. This package has its own lockfile; there is no root `package.json`
in this repository, so do not run `npm ci` from the repository root.

## Render

`render.yaml` in this directory defines the `eprocurement-web` Node service.

Render notes:

-   Set the service's root directory to `apps/web` in the Render dashboard, so the
    build and start commands run against this package.
-   Build command: `npm ci && npm run build`
-   Start command: `npm run start`
-   The production start script uses `next start`, which lets Render provide the port via the `PORT` environment variable.
-   `NEXT_PUBLIC_*` variables are compiled into the frontend bundle at build time, so changing them requires a new deploy.

Environment variables:

-   `NEXT_PUBLIC_API_URL` - API base URL, for example `http://localhost:5000`.
-   `NEXT_PUBLIC_APP_BASE_PATH` - Set only if you are serving the app from a subpath.
-   `NEXT_PUBLIC_SITE_URL` - Absolute site URL used for SEO metadata.

## Coding Standards & Naming Conventions

-   **Frontend (React/TypeScript):** All components, variables, properties, and types must use **PascalCase**.
-   **Database (PostgreSQL):** All schemas, tables, and columns must be **snake_case**.
-   **API Data Transformation:** Ensure that API responses in snake_case are mapped to PascalCase objects in the frontend as required.

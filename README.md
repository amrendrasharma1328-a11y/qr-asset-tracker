# AssetTrace — QR-Based Asset Tracking System

AssetTrace is a full-stack asset lifecycle and QR tracking system for institutions. It combines role-aware asset management, allotment and transfer history, QR labels, public asset lookup, reporting, activity logs, and account/department administration in a responsive light operations interface inspired by the Sightline perception visual.

The public landing page includes a dependency-free, WebGL-based LiDAR-style visual with tracked assets and orbit controls.

## Technology stack

- Frontend: React 19, React Router, Vite
- Backend: Node.js, Express 5
- Database: PostgreSQL 14+
- Authentication: JWT, bcrypt
- Validation: Zod
- QR generation: `qrcode`
- Graphics: native WebGL and inline shaders
- Testing: Node test runner with live API integration tests

## Implemented features

### Asset management

- Create, edit, view, search, filter, paginate, and safely delete assets
- Department, category, status, room, purchase date, cost, and unique asset code fields
- Automatic department/year/sequential asset codes
- Exact-asset duplicate prevention on create and edit
- Safe deletion that blocks assets with allotment or transfer history

### QR and public lookup

- Unique database-backed QR identifier for every asset
- Individual downloadable SVG QR labels containing asset code and name
- Printable HTML sheet for multiple selected assets
- Public QR page with basic asset information
- Authenticated full-detail endpoint with backend authorization
- Invalid QR error page

### Allotment and transfers

- Allot assets to authorized staff
- Transfer between staff and departments
- Update room/location and status transactionally
- Permanent, append-only transfer history with previous/new department and holder
- Actor, reason, and timestamp on every history entry
- Database trigger prevents normal update/delete of transfer history
- Duplicate active allotments and inconsistent states rejected

### Access control

- Admin: institution-wide access, user and department administration
- Department Head: own department assets and authorized staff only
- Staff: only assets currently allotted to the signed-in user
- User role and department are re-read from PostgreSQL on every authenticated request
- Authorization is enforced in SQL/API routes, not only by hidden UI controls

### Reports and activity

- Department, status, category, repair, and cost analytics
- Permission-scoped CSV export
- Activity for creation, updates, allotments, transfers, and status changes
- Timestamp, actor, department, and asset details

### UI and experience

- Existing application structure preserved with the new light Sightline-inspired visual system
- Responsive desktop, tablet, and mobile layouts
- Loading, empty, validation, network, and API error states
- Public AssetTrace landing hero with a real ray-traced LiDAR point cloud
- 40 channels, 1,440 azimuth steps, 70 m range, animated sweep, agent tracking, labels, and orbit controls
- Reduced-motion and no-WebGL fallbacks

## Database schema

The schema is in [`server/src/schema.sql`](server/src/schema.sql).

| Table | Purpose |
|---|---|
| `departments` | Department code/name and metadata |
| `users` | Authentication, role, department, active state |
| `assets` | Asset details, status, QR identifier, and unique code |
| `asset_allotments` | Current and historical staff allotment records |
| `asset_transfers` | Immutable allotment/transfer history |
| `activity_log` | User-visible asset activity |

Important constraints:

- One active allotment per asset via a partial unique index
- Asset codes and QR identifiers are unique
- Transfer history is protected by a PostgreSQL trigger
- Asset deletion is blocked by application checks when history exists
- Asset status and cost use database constraints

## Local installation

Requirements:

- Node.js 20+
- PostgreSQL 14+
- npm

```bash
git clone https://github.com/amrendrasharma1328-a11y/qr-asset-tracker.git
cd qr-asset-tracker

# Database
createdb qr_assets

# API
cd server
cp .env.example .env
npm install
npm run db:setup
npm run dev

# Frontend
cd ../client
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:4000`.

## Environment variables

Copy [`server/.env.example`](server/.env.example) to `server/.env`.

| Variable | Purpose | Example |
|---|---|---|
| `PORT` | API port | `4000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgres://user:password@host:5432/database` |
| `JWT_SECRET` | HS256 signing secret; at least 32 characters | Generate with `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | Session lifetime | `8h` |
| `CLIENT_ORIGIN` | Comma-separated allowed frontend origins | `http://localhost:5173` |
| `TRUST_PROXY` | Trust one proxy in deployed environments | `true` |
| `SERVE_CLIENT` | Let Express serve `client/dist` | `false` |

Never commit `.env`, production database URLs, JWT secrets, or real credentials.

## Database setup and migration

For a clean development database:

```bash
cd server
npm run db:setup
```

This intentionally drops and recreates application tables and seeds demo data. Do not run it against production.

For an existing Phase 1 database:

```bash
cd server
npm run db:migrate
```

The migration safely adds QR identifiers, transfer-holder fields, immutable-history triggers, indexes, and the asset code sequence without dropping existing records.

## Demo accounts

The seeded development password is `Password@123`. It is intentionally non-production demo data.

| Role | Email |
|---|---|
| Admin | `admin@college.edu` |
| Department Head | `head.cse@college.edu` |
| Staff | `rohit.cse@college.edu` |

Additional department-head and staff accounts are created by the seed script.

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Assets | `GET/POST /api/assets`, `GET/PATCH/DELETE /api/assets/:id` |
| Allotment | `POST /api/assets/:id/allot` |
| Transfers | `POST /api/assets/:id/transfer` |
| QR | `GET /api/assets/:id/qr-label.svg`, `GET /api/assets/qr-sheet?ids=` |
| Public QR | `GET /api/public/assets/:identifier` |
| Reports | `GET /api/reports/summary`, `GET /api/reports/export.csv` |
| Activity | `GET /api/activity` |
| Management | `GET/POST/PATCH/DELETE /api/management/departments`, `GET/POST/PATCH /api/management/users` |
| Dashboard | `GET /api/dashboard`, `GET /api/dashboard/notifications` |

Protected routes require `Authorization: Bearer <JWT>`.

## Validation and test commands

```bash
# Frontend production build
npm run build --prefix client

# Server syntax
node --check server/src/index.js

# API integration suite (requires the API and a seeded database)
cd server
npm start
# In another terminal:
npm test
```

The test suite covers login, role restrictions, protected routes, asset creation/editing, duplicate prevention, public QR lookup, QR labels/sheets, allotment, transfer, immutable history, reports, and CSV export.

## Assumptions

- Each asset belongs to exactly one department.
- A staff member belongs to one department.
- A staff allotment is the active holder; an unassigned department asset has no holder.
- Department Heads may transfer only within their own department.
- The public QR page exposes only basic asset information.
- QR URLs use the configured frontend origin.
- The seeded demo data is for development and demonstration only.

## Features not implemented

- Bulk CSV import and row-level import review
- Physical verification sessions and “not found” scans
- Email/password reset and MFA
- Approval workflows
- File attachments and depreciation schedules

These optional features were intentionally left out until required core workflows were implemented and tested.

## Deployment

### PostgreSQL

Create a managed PostgreSQL database, configure TLS if supplied by the provider, and set `DATABASE_URL` in the backend environment. Run `npm run db:migrate --prefix server` for an existing database. Use `db:setup` only for disposable demo environments.

### Backend

Deploy `server/` to Render, Railway, Fly.io, or another Node host:

- Build: `npm install --prefix server`
- Start: `npm start --prefix server`
- Set `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN`, and `TRUST_PROXY`
- Set `CLIENT_ORIGIN` to the exact deployed frontend origin (for example `https://app.example.com`)
- Set `SERVE_CLIENT=false` when frontend and backend are deployed separately

### Frontend

Build with `npm run build --prefix client` and deploy `client/dist` to Vercel, Netlify, Cloudflare Pages, or a static host. Configure the host to rewrite unknown routes to `index.html`.

Set this frontend build variable to the public backend URL:

```bash
VITE_API_URL=https://your-api.example.com
```

The Vercel deployment uses `client/api/[...path].js` to proxy `/api/*` to the configured backend, so the browser never needs cross-origin API requests.

The frontend will otherwise call `/api` on the static host, which produces a 404 when the backend is deployed separately.

For a single-host deployment, set `SERVE_CLIENT=true` after building the frontend and deploy the repository with `client/dist` available to the backend.

### Production security

- Use a long random `JWT_SECRET`
- Restrict `CLIENT_ORIGIN` to exact HTTPS origins
- Enable `TRUST_PROXY=true` only behind a trusted reverse proxy
- Use HTTPS and secure database credentials
- Rotate demo credentials before exposing the application
- Never commit `.env` or secrets

## Submission links

- Repository: https://github.com/amrendrasharma1328-a11y/qr-asset-tracker
- Live application: not published yet; deploy using the instructions above
- Walkthrough: generated in the session artifacts as `assettrace-walkthrough.js`; a `.webm` recording remains pending because the integrated recorder could not finalize the destination file in this environment

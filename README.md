# AssetTrace — QR-Based College Asset Tracking (Phase 1)

React + Vite · Express · PostgreSQL · JWT (bcrypt, cost 12)

## Run
```bash
# 1. Database (any PostgreSQL 14+)
createdb qr_assets
# 2. API
cd server && cp .env.example .env   # set DATABASE_URL and a 32+ char JWT_SECRET
npm install && npm run db:setup      # creates schema + seed data (destructive: drops tables)
npm run dev                          # http://localhost:4000
# 3. Client
cd ../client && npm install && npm run dev   # http://localhost:5173 (proxies /api)
# Tests (API must be running)
cd ../server && npm test
```

## Demo accounts (password `Password@123`)
| Role | Email |
|---|---|
| Admin | admin@college.edu |
| Department Head | head.cse@college.edu (also head.ece / mech / civil / lib / adm) |
| Staff | rohit.cse@college.edu, priya.cse@college.edu, sanjay.ece@college.edu … |

## Phase 1 — implemented
- **Auth:** login, bcrypt hashing, JWT (HS256, 8h), protected routes, logout, session restore, auto sign-out on expired token, login rate limit (20/15 min), uniform error for unknown user vs wrong password, zod validation.
- **RBAC (enforced in SQL, not just UI):** Admin = everything; Department Head = own department only (client `department_id` param ignored); Staff = only actively allotted assets. User is re-read from DB on every request.
- **Schema:** departments, users, assets, asset_allotments (one active allotment per asset, partial unique index), asset_transfers, activity_log; enums for role and status.
- **Seed:** 6 departments, 14 users, 132 assets, 28 allotments, 24 transfers, activity history (deterministic).
- **API:** `POST /api/auth/login|logout`, `GET /api/auth/me`, `GET /api/dashboard`, `GET /api/dashboard/notifications`, `GET /api/assets?q=&status=`.
- **UI:** sidebar, sticky header with search, notifications, profile menu, mobile drawer + bottom nav; three role dashboards; searchable/filterable assets table; true-black design tokens, 1px borders, crosshair frame corners, mono only for IDs/dates/costs.

## Not yet built (next phases)
Asset create/edit, allot/transfer/status-change workflows, QR generation + scan page, user & department management, approvals, audit export.

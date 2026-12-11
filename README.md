# AssetTrace - QR-Based Asset Tracking System

AssetTrace is a full-stack institutional asset management system. It helps an organization register assets, generate QR labels, track allotment and transfers, maintain immutable history, control access by role, and produce reports.

The project contains:

- A React/Vite frontend for administrators, department heads, and staff
- An Express REST API
- A PostgreSQL database
- JWT authentication and role-based authorization
- QR label and public QR lookup workflows
- Staff self-registration requests with approval/rejection
- Responsive hand-drawn UI with paper texture, wobbly borders, and hard shadows

---

## Table of Contents

1. [Project Summary](#project-summary)
2. [Key Features](#key-features)
3. [Technology Stack](#technology-stack)
4. [System Architecture](#system-architecture)
5. [Data Flow](#data-flow)
6. [Database Design](#database-design)
7. [User Roles and Permissions](#user-roles-and-permissions)
8. [Frontend Routes](#frontend-routes)
9. [Backend API Routes](#backend-api-routes)
10. [Authentication and Authorization](#authentication-and-authorization)
11. [Project Structure](#project-structure)
12. [Local Setup](#local-setup)
13. [Environment Variables](#environment-variables)
14. [Database Commands](#database-commands)
15. [Demo Accounts](#demo-accounts)
16. [Build and Testing](#build-and-testing)
17. [Deployment](#deployment)
18. [Security Notes](#security-notes)
19. [Limitations and Future Scope](#limitations-and-future-scope)

---

## Project Summary

AssetTrace replaces spreadsheet-based asset tracking with a centralized system where every asset has:

- A unique asset code
- A unique QR identifier
- A department, room, category, purchase date, and cost
- A lifecycle status
- Optional current staff allotment
- Permanent transfer/allotment history
- Activity logs and reportable data

The system is designed for an educational institution, but it can be adapted for offices, laboratories, libraries, hospitals, warehouses, or other organizations.

---

## Key Features

### Asset Management

- Add, edit, view, search, filter, paginate, and delete assets
- Automatic asset codes such as `CSE-2026-00001`
- Department, category, status, room, purchase date, and cost tracking
- Duplicate asset validation
- Safe delete rules when allotment or transfer history exists
- Responsive asset table for desktop and mobile

### QR Workflow

- Unique QR identifier for every asset
- Downloadable SVG QR label
- Printable HTML QR sheet for selected assets
- Public QR record page
- Basic public details without exposing cost, holder, or private records
- Authentication required for complete asset details

### Allotment and Transfer

- Allot an asset to an active staff member in the same department
- Transfer an asset between departments
- Assign or unassign a staff holder during transfer
- Update room/location during transfer
- Automatically update asset status
- Store permanent transfer/allotment history
- Prevent modification or deletion of transfer history

### Staff Access Requests

- A new staff member submits a request from `/signup`
- The request includes name, department, and chosen password
- Department heads approve requests for their own department
- Admins approve requests for any department
- Approval creates a staff account and generates a unique login email
- Rejected requests are marked as handled
- Pending requests are visible in the Requests page

### Dashboard and Reports

- Role-specific dashboard metrics
- Department/category distribution
- Recent activity and transfers
- Asset status summary
- Cost and book-value reports
- Repair list
- CSV export with role-scoped records

### Administration

- Create departments
- Create users
- Assign roles and departments
- Activate or deactivate accounts
- Generate missing email/password credentials for manually added users
- View department and user records

### UI/UX

- Warm paper background and dot texture
- Kalam headings and Patrick Hand body typography
- Wobbly borders and hard offset shadows
- Responsive sidebar and mobile bottom navigation
- Loading, empty, validation, and error states
- Accessible labels and keyboard-focus styles

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 |
| Routing | React Router 7 |
| Build tool | Vite 8 |
| Backend | Node.js and Express 5 |
| Database | PostgreSQL |
| Authentication | JSON Web Token (JWT) |
| Password security | bcryptjs |
| Validation | Zod |
| QR generation | qrcode |
| API security | Helmet, CORS, rate limiting |
| Testing | Node.js test runner |
| Deployment | Vercel frontend, Render-compatible API |

---

## System Architecture

```mermaid
flowchart LR
    U[User / Browser] -->|HTTP / HTTPS| F[React + Vite Frontend]
    F -->|REST API + Bearer JWT| A[Express API Server]
    A -->|Parameterized SQL| D[(PostgreSQL Database)]

    subgraph Frontend
        F --> LP[Landing / Login / Signup]
        F --> APP[Dashboard / Assets / Reports / Activity]
        F --> ADM[Management / Requests]
        F --> QR[Public QR Page]
    end

    subgraph Backend
        A --> AUTH[Authentication]
        A --> ASSET[Asset APIs]
        A --> REPORT[Reports APIs]
        A --> SIGNUP[Signup Request APIs]
        A --> MGMT[Management APIs]
    end

    subgraph Database
        D --> DEPT[departments]
        D --> USERS[users]
        D --> ASSETS[assets]
        D --> ALLOT[asset_allotments]
        D --> TRANSFER[asset_transfers]
        D --> ACT[activity_log]
        D --> REQUESTS[signup_requests]
    end
```

### Architecture Summary

1. The browser loads the React application from Vite or a static host.
2. The frontend sends REST requests to `/api/...`.
3. Express validates requests and verifies JWT tokens.
4. Authorization middleware checks the user's role and department.
5. PostgreSQL queries retrieve or update data.
6. The API returns JSON or a downloadable file.
7. React renders loading, success, empty, or error states.

---

## Data Flow

### Login Flow

```mermaid
sequenceDiagram
    participant User
    participant React
    participant Express
    participant PostgreSQL

    User->>React: Enter email and password
    React->>Express: POST /api/auth/login
    Express->>PostgreSQL: Find active user
    PostgreSQL-->>Express: User + password hash
    Express->>Express: Verify bcrypt password
    Express->>Express: Sign JWT
    Express-->>React: token + user profile
    React->>React: Store token and open dashboard
```

### Asset Creation Flow

```mermaid
sequenceDiagram
    participant Admin
    participant React
    participant Express
    participant PostgreSQL

    Admin->>React: Submit asset form
    React->>Express: POST /api/assets
    Express->>Express: Validate role and input
    Express->>PostgreSQL: Check duplicate and department
    Express->>PostgreSQL: Generate asset code and insert asset
    Express->>PostgreSQL: Insert activity log
    PostgreSQL-->>Express: Created asset
    Express-->>React: 201 Created
    React-->>Admin: Show updated asset list
```

### Signup Approval Flow

```mermaid
sequenceDiagram
    participant Staff
    participant DepartmentHead
    participant Express
    participant PostgreSQL

    Staff->>Express: POST /api/signup/request
    Express->>PostgreSQL: Store pending request and password hash
    DepartmentHead->>Express: GET /api/signup/requests
    Express->>PostgreSQL: Fetch pending department requests
    DepartmentHead->>Express: POST /api/signup/requests/:id/approve
    Express->>PostgreSQL: Create staff account
    Express->>PostgreSQL: Mark request approved
    Express-->>DepartmentHead: Generated login email
    DepartmentHead-->>Staff: Share login email
```

---

## Database Design

The database schema is in [`server/src/schema.sql`](server/src/schema.sql).

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : contains
    DEPARTMENTS ||--o{ ASSETS : owns
    USERS ||--o{ ASSET_ALLOTMENTS : receives
    ASSETS ||--o{ ASSET_ALLOTMENTS : has
    ASSETS ||--o{ ASSET_TRANSFERS : has_history
    USERS ||--o{ ASSET_TRANSFERS : performs
    USERS ||--o{ ACTIVITY_LOG : performs
    ASSETS ||--o{ ACTIVITY_LOG : records
    DEPARTMENTS ||--o{ ACTIVITY_LOG : scopes
    DEPARTMENTS ||--o{ SIGNUP_REQUESTS : requests
    USERS o|--o{ SIGNUP_REQUESTS : approves

    DEPARTMENTS {
        int id PK
        varchar code UK
        varchar name UK
        timestamptz created_at
    }

    USERS {
        int id PK
        varchar name
        varchar email UK
        text password_hash
        enum role
        int department_id FK
        boolean is_active
        timestamptz created_at
    }

    ASSETS {
        int id PK
        varchar asset_code UK
        varchar qr_identifier UK
        varchar name
        varchar category
        date purchase_date
        numeric cost
        int department_id FK
        varchar room
        enum status
        timestamptz created_at
        timestamptz updated_at
    }

    ASSET_ALLOTMENTS {
        int id PK
        int asset_id FK
        int user_id FK
        int allotted_by FK
        timestamptz allotted_at
        timestamptz returned_at
    }

    ASSET_TRANSFERS {
        int id PK
        int asset_id FK
        int from_department_id FK
        int to_department_id FK
        int from_user_id FK
        int to_user_id FK
        varchar from_room
        varchar to_room
        int transferred_by FK
        varchar action
        text reason
        timestamptz created_at
    }

    ACTIVITY_LOG {
        int id PK
        int asset_id FK
        int user_id FK
        int department_id FK
        varchar action
        text details
        timestamptz created_at
    }

    SIGNUP_REQUESTS {
        int id PK
        varchar name
        int department_id FK
        text password_hash
        varchar status
        int user_id FK
        int decided_by FK
        timestamptz created_at
        timestamptz decided_at
    }
```

### Important Database Rules

- One active allotment per asset is enforced by a partial unique index.
- Asset code and QR identifier are unique.
- Transfer history is protected by a PostgreSQL trigger.
- Asset cost cannot be negative.
- Admin users do not belong to a department.
- Department heads and staff must belong to a department.
- Asset deletion is blocked if allotment or transfer history exists.
- Database foreign keys protect referenced records.

---

## User Roles and Permissions

| Capability | Admin | Department Head | Staff |
|---|---:|---:|---:|
| View dashboard | All departments | Own department | Allotted assets |
| Create/edit assets | Yes | Own department | No |
| Delete assets | Yes | Own department | No |
| Allot assets | Yes | Own department | No |
| Transfer assets | Any department | Own department only | No |
| View reports | All departments | Own department | Own assets |
| Export CSV | Scoped | Scoped | Scoped |
| View activity | All | Own department | Allotted assets |
| Manage departments | Yes | No | No |
| Manage users | Yes | No | No |
| Approve signup requests | Any department | Own department | No |
| View public QR record | Yes | Yes | Yes |

---

## Frontend Routes

| Route | Access | Page |
|---|---|---|
| `/` | Public | Landing page |
| `/login` | Public guest | Sign in |
| `/signup` | Public guest | Staff access request |
| `/qr/:identifier` | Public | Public QR asset record |
| `/dashboard` | Authenticated | Role-specific dashboard |
| `/assets` | Authenticated | Asset list and filters |
| `/assets/:id` | Authenticated | Asset details, allotment, transfer, history |
| `/reports` | Authenticated | Analytics and CSV export |
| `/activity` | Authenticated | Activity log |
| `/management` | Admin | Departments and users |
| `/requests` | Admin/Department Head | Pending signup requests |

Any unknown route redirects to `/`.

---

## Backend API Routes

Base URL: `/api`

### Health and Authentication

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/health` | Public | API health check |
| POST | `/api/auth/login` | Public | Login and JWT generation |
| GET | `/api/auth/me` | Authenticated | Current user |
| POST | `/api/auth/logout` | Authenticated | Logout response |

### Assets

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/assets` | Authenticated | List/search/filter assets |
| GET | `/api/assets/categories` | Authenticated | Distinct categories |
| GET | `/api/assets/qr-sheet?ids=1,2` | Authenticated | Printable QR sheet |
| GET | `/api/assets/:id` | Authenticated | Asset details and history |
| POST | `/api/assets` | Admin/Department Head | Create asset |
| PATCH | `/api/assets/:id` | Admin/Department Head | Update asset |
| DELETE | `/api/assets/:id` | Admin/Department Head | Delete safe asset |
| POST | `/api/assets/:id/allot` | Admin/Department Head | Allot to staff |
| POST | `/api/assets/:id/transfer` | Admin/Department Head | Transfer asset |
| GET | `/api/assets/:id/qr-label.svg` | Authenticated | Download QR label |

### Public QR

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/public/assets/:identifier` | Public | Basic asset details from QR |

### Dashboard and Activity

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/dashboard` | Authenticated | Role-specific dashboard |
| GET | `/api/dashboard/notifications` | Authenticated | Recent activity |
| GET | `/api/activity` | Authenticated | Paginated activity log |

### Reports

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/reports/summary` | Authenticated | Report summary |
| GET | `/api/reports/export.csv` | Authenticated | Scoped CSV export |

### Management

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/management/departments` | Admin/Department Head | List departments |
| POST | `/api/management/departments` | Admin | Create department |
| PATCH | `/api/management/departments/:id` | Admin | Update department |
| DELETE | `/api/management/departments/:id` | Admin | Delete unused department |
| GET | `/api/management/users` | Admin/Department Head | List users |
| POST | `/api/management/users` | Admin | Create user |
| PATCH | `/api/management/users/:id` | Admin | Update/reactivate/deactivate user |

### Signup Requests

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/signup/departments` | Public | Department options |
| POST | `/api/signup/request` | Public | Submit staff access request |
| GET | `/api/signup/requests` | Admin/Department Head | Pending requests |
| POST | `/api/signup/requests/:id/approve` | Admin/Department Head | Approve request |
| POST | `/api/signup/requests/:id/reject` | Admin/Department Head | Reject request |

Protected requests use:

```http
Authorization: Bearer <JWT>
```

---

## Authentication and Authorization

### Authentication

- Passwords are hashed using bcrypt
- Login returns an HS256 JWT
- The default token lifetime is 8 hours
- The frontend stores the token in local storage
- The backend verifies the token on every protected request
- The user's role, department, and active status are re-read from PostgreSQL

### Authorization

- UI conditions hide unavailable actions
- Backend middleware independently verifies roles
- Asset queries use SQL scopes:
  - Admin: all assets
  - Department Head: own department
  - Staff: currently allotted assets
- Department heads cannot transfer outside their department
- Signup approval is scoped to the department head's department

---

## Project Structure

```text
qr-asset-tracker/
|-- client/
|   |-- api/
|   |   `-- [...path].js          # Vercel API proxy
|   |-- src/
|   |   |-- components/
|   |   |   |-- Layout.jsx       # Navigation and shell
|   |   |   `-- ui.jsx           # Shared UI helpers
|   |   |-- pages/
|   |   |   |-- Landing.jsx
|   |   |   |-- Login.jsx
|   |   |   |-- Signup.jsx
|   |   |   |-- Requests.jsx
|   |   |   |-- Dashboard.jsx
|   |   |   |-- Assets.jsx
|   |   |   |-- AssetDetail.jsx
|   |   |   |-- Reports.jsx
|   |   |   |-- Activity.jsx
|   |   |   |-- Management.jsx
|   |   `-- QRPage.jsx
|   |   |-- App.jsx
|   |   |-- api.js
|   |   |-- auth.jsx
|   |   |-- main.jsx
|   |   `-- styles.css
|   |-- package.json
|   `-- vite.config.js
|-- server/
|   |-- src/
|   |   |-- routes/
|   |   |   |-- auth.js
|   |   |   |-- signup.js
|   |   |   |-- assets.js
|   |   |   |-- dashboard.js
|   |   |   |-- reports.js
|   |   |   |-- activity.js
|   |   |   |-- public.js
|   |   |   `-- management.js
|   |   |-- middleware/auth.js
|   |   |-- db.js
|   |   |-- index.js
|   |   |-- schema.sql
|   |   |-- migration.sql
|   |   `-- seed.js
|   |-- test/
|   |-- .env.example
|   `-- package.json
|-- api/
|   `-- [...path].js
|-- vercel.json
`-- README.md
```

---

## Local Setup

### Requirements

- Node.js 20 or newer
- npm
- PostgreSQL 14 or newer
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/amrendrasharma1328-a11y/qr-asset-tracker.git
cd qr-asset-tracker
```

### 2. Create PostgreSQL Database

```bash
createdb qr_assets
```

Or create it from pgAdmin with the name `qr_assets`.

### 3. Configure the Server

```bash
cd server
cp .env.example .env
npm install
```

Update `server/.env` with your database URL and a secure JWT secret.

### 4. Initialize the Database

For a new development database:

```bash
npm run db:setup
```

For an existing database:

```bash
npm run db:migrate
```

### 5. Start the API

```bash
npm run dev
```

API URL: `http://localhost:4000`

### 6. Start the Frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Frontend URL: `http://localhost:5173`

---

## Environment Variables

### Server Variables

| Variable | Required | Description |
|---|---:|---|
| `PORT` | No | API port; default `4000` |
| `DATABASE_URL` | Yes | PostgreSQL connection URL |
| `JWT_SECRET` | Yes | JWT signing secret, at least 32 characters |
| `JWT_EXPIRES_IN` | No | Token lifetime, default `8h` |
| `CLIENT_ORIGIN` | Yes | Comma-separated allowed frontend origins |
| `TRUST_PROXY` | No | Set `true` only behind a trusted reverse proxy |
| `SERVE_CLIENT` | No | Set `true` to serve `client/dist` from Express |

Example:

```env
PORT=4000
DATABASE_URL=postgres://user:password@localhost:5432/qr_assets
JWT_SECRET=replace-this-with-a-long-random-secret
JWT_EXPIRES_IN=8h
CLIENT_ORIGIN=http://localhost:5173
TRUST_PROXY=false
SERVE_CLIENT=false
```

### Frontend Variables

| Variable | Description |
|---|---|
| `VITE_API_URL` | Public API origin; leave empty for same-origin `/api` |

Example:

```env
VITE_API_URL=https://your-api.onrender.com
```

Never commit real `.env` files or secrets.

---

## Database Commands

### Fresh Development Database

```bash
cd server
npm run db:setup
```

This creates tables, indexes, constraints, and demo data. It drops existing application tables, so never run it in production.

### Existing Database Migration

```bash
cd server
npm run db:migrate
```

This adds required columns and tables without dropping existing records.

### Start Server

```bash
cd server
npm start
```

---

## Demo Accounts

The seed script uses the development password:

```text
Password@123
```

| Role | Email |
|---|---|
| Admin | `admin@college.edu` |
| Department Head | `head.cse@college.edu` |
| Staff | `rohit.cse@college.edu` |

The seed script also creates additional department heads and staff users.

> Demo credentials are for development only. Change or remove them before production deployment.

---

## Build and Testing

### Frontend Production Build

```bash
npm run build --prefix client
```

Build output:

```text
client/dist
```

### Server Syntax Check

```bash
node --check server/src/index.js
node --check server/src/routes/signup.js
node --check server/src/routes/assets.js
```

### API Integration Tests

Start the API and ensure the database is seeded:

```bash
cd server
npm start
```

In another terminal:

```bash
cd server
npm test
```

The tests cover:

- Login and authentication
- Protected routes
- Asset creation and update
- Duplicate validation
- QR lookup and QR label generation
- Allotment and transfer
- Immutable history
- Reports and CSV export

---

## Deployment

### PostgreSQL

1. Create a managed PostgreSQL database.
2. Configure `DATABASE_URL`.
3. Run `npm run db:migrate --prefix server` for an existing database.
4. Use `npm run db:setup --prefix server` only for a disposable demo database.

### Backend on Render or Railway

Recommended settings:

```text
Root directory: server
Build command: npm install
Start command: npm start
```

Set:

```text
DATABASE_URL
JWT_SECRET
JWT_EXPIRES_IN
CLIENT_ORIGIN
TRUST_PROXY=true
SERVE_CLIENT=false
```

### Frontend on Vercel

The repository includes `vercel.json`:

```json
{
  "buildCommand": "npm run build --prefix client",
  "outputDirectory": "client/dist",
  "routes": [
    { "handle": "filesystem" },
    { "src": "/.*", "dest": "/index.html" }
  ]
}
```

Set `VITE_API_URL` to the deployed backend URL, or use the included Vercel proxy.

The proxy forwards `/api/*` requests to:

```text
https://qr-asset-tracker-vk4p.onrender.com
```

Update that URL in `client/api/[...path].js` if the backend domain changes.

### Single-Host Deployment

1. Build the frontend.
2. Set `SERVE_CLIENT=true`.
3. Start the Express server.
4. Express serves `client/dist` and routes unknown pages to `index.html`.

---

## Security Notes

- Use a long random `JWT_SECRET`
- Use HTTPS in production
- Restrict CORS origins to exact HTTPS domains
- Keep database credentials outside source control
- Enable `TRUST_PROXY` only behind a trusted proxy
- Rotate demo credentials before production use
- Apply database backups and monitoring
- Keep dependencies updated
- Do not expose password hashes or JWT tokens in logs
- Use server-side authorization even when UI controls are hidden

---

## Limitations and Future Scope

### Current Limitations

- No email notification service
- No password reset workflow
- No multi-factor authentication
- No bulk CSV import
- No depreciation schedule
- No image/file attachments
- No physical audit session workflow
- No real-time WebSocket updates

### Possible Future Enhancements

- Email notifications for approvals and transfers
- Password reset and account recovery
- QR scanning from mobile camera
- Audit/verification sessions
- Asset depreciation and warranty tracking
- File attachments and invoices
- Bulk import/export
- Dashboard charts
- Audit logs with advanced filtering
- Mobile/PWA support
- Automated CI/CD and test coverage
- Notification preferences
- Multi-institution support

---

## Submission Summary

AssetTrace demonstrates:

- Full-stack development
- React component design
- REST API development
- PostgreSQL schema design
- Authentication and role-based authorization
- Transactional business workflows
- Immutable audit history
- QR-based asset access
- Responsive UI development
- Secure configuration and deployment practices

Repository:

```text
https://github.com/amrendrasharma1328-a11y/qr-asset-tracker
```

# EventEase — Event Ticket Booking System

EventEase is a full-stack Event Ticket Booking System built with **TypeScript, React, Vite, Tailwind CSS, Express, and MongoDB (Mongoose)** following Clean Architecture and strict **Test-Driven Development (Red → Green → Refactor)**.

- **Public GitHub Repository:** https://github.com/divyanshusinghtiwari/EventEase

---

## Problem Statement

Event platforms frequently suffer from overselling under concurrent requests, inconsistent pricing after ticket updates, weak separation between attendee and admin capabilities, and timezone-sensitive date filtering bugs. EventEase addresses these requirements with:

- Role-separated JWT authentication (`"user"` and `"admin"`), with admin accounts created strictly out-of-band.
- Atomic single-document seat inventory reservation (`availableSeats >= tickets`) to prevent overselling and negative stock.
- Price snapshotting (`unitPriceSnapshot`, rounded `totalPrice`) so historical bookings remain unaffected by subsequent ticket price changes.
- Atomic single-use cancellation (`status: "confirmed" → "cancelled"`) to restore seats exactly once.
- Full-stack validation, security headers, authentication rate limiting, and accessible UI feedback.

---

## Key Features

### Attendee (`user`)
- Register and log in securely (bcrypt password hashing + `HS256` JWT session).
- Browse upcoming events sorted chronologically with pagination (`GET /api/events`).
- Search upcoming events by event name, venue, category, inclusive UTC date range (`startDate`, `endDate`), and price bounds (`minPrice`, `maxPrice`).
- Book an integer quantity of tickets (`POST /api/events/:id/book`) with concurrency-safe inventory reservation and automatic past/sold-out blocking.
- View personal booking history (`GET /api/bookings/me`) with event details and price snapshots.
- Cancel confirmed personal bookings prior to event start (`POST /api/bookings/:id/cancel`) with UI confirmation and single-restoration seat protection.
- Automatic session clearance and redirect to `/login` when an authenticated API call returns `401 Unauthorized`.

### Administrator (`admin`)
- All attendee capabilities plus protected `/admin` event management routes.
- Create, edit (all 7 event fields), and delete events (`POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`).
- Atomically add seat inventory to existing events (`POST /api/events/:id/add-seats`).
- Paginated and filterable admin event listing with boundary handling.
- Enforce unique case-insensitive `eventCode` constraints (`409 Conflict` on duplicates).

---

## Technology Stack

- **Frontend:** React 19, TypeScript 5.7, Vite 6.4, React Router 7, Tailwind CSS 4
- **Backend:** Node.js, Express 4, TypeScript 5.7
- **Database:** MongoDB + Mongoose 9.13 (`mongodb` driver 7.9)
- **Security & Middleware:** `jsonwebtoken` (`HS256` pinned), `bcryptjs`, `helmet` 9, `express-rate-limit` 8, `cors`
- **Backend Testing:** Jest 30 + Supertest 7 + `mongodb-memory-server` 12 (tests only)
- **Frontend Testing:** Vitest 5 + React Testing Library 16 + jsdom

---

## Architecture Overview

- **Backend Clean Architecture (`backend/src/`):**
  - `domain/` — Pure TypeScript entities (`User`, `Event`, `Booking`), domain error classes (`AppErrors`), and repository interfaces (`IUserRepository`, `IEventRepository`, `IEventInventoryRepository`, `IBookingRepository`).
  - `application/` — Framework-independent services (`AuthService`, `EventService`, `BookingService`, `SeatInventoryService`), validators, and port interfaces (`IPasswordHasher`, `ITokenService`).
  - `infrastructure/` — Mongoose models/repositories, `BcryptPasswordHasher`, `JwtTokenService`, runtime environment loader (`env.ts`), and controlled CLI admin seed (`seedAdminCli.ts`).
  - `presentation/` — Express app factory (`app.ts`), thin controllers, JWT/role/rate-limit/error middlewares, and route bindings.
- **Frontend Feature Layout (`frontend/src/`):**
  - `api/` — Typed `fetch` client with Bearer token injection, `ApiError` parsing, and `registerUnauthorizedHandler`.
  - `context/` — `AuthContext` managing persistent `localStorage` session and unauthorized session expiry handling.
  - `components/` — `Navbar` (responsive mobile menu), `ProtectedRoute`, and accessible `StatusFeedback` alerts/spinners.
  - `pages/` & `features/` — `EventsPage`, `EventCard`, `LoginPage`, `RegisterPage`, `MyBookingsPage`, and `AdminEventsPage`.

See [docs/architecture.md](./docs/architecture.md), [docs/data-model.md](./docs/data-model.md), and [docs/api-spec.md](./docs/api-spec.md) for detailed specifications.

---

## Folder Structure

```text
EventEase/
├── .env.example                      # Top-level environment template
├── .gitignore                        # Excludes .env*, node_modules, dist, coverage, logs
├── package.json                      # npm workspaces root scripts
├── README.md                         # Project guide and AI usage disclosure
├── DEVELOPMENT_PLAN.md               # Phased TDD plan and current progress
├── backend/
│   ├── package.json
│   ├── jest.config.cjs
│   ├── tsconfig.json
│   ├── .env.example                  # Backend runtime & admin seed template
│   ├── src/
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   ├── presentation/
│   │   └── server.ts                 # Persistent MongoDB + Express bootstrap
│   └── tests/
│       ├── unit/
│       ├── integration/
│       └── helpers/
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── vitest.config.ts
│   ├── tsconfig.json
│   ├── .env.example                  # Frontend VITE_API_BASE_URL template
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── features/
│   │   ├── pages/
│   │   └── types/
│   └── tests/
│       ├── unit/
│       ├── integration/
│       └── helpers/
├── tests/                            # Reserved root cross-stack placeholders
├── docs/                             # Engineering specs, test report, checklist
└── prompts/                          # Verbatim AI prompts and unedited transcript export
```

---

## Prerequisites

- **Node.js:** v22+ / v24 LTS recommended (verified in workspace on `v24.14.0`)
- **npm:** v10+ / v11 (verified in workspace on `11.9.0`)
- **Git:** v2+ (verified on `2.53.0.windows.1`)
- **MongoDB:** Running persistent MongoDB server (`mongod`) accessible via `MONGO_URI` (for local runtime and admin seeding; automated backend tests use `mongodb-memory-server`)

---

## Installation

Install all workspace dependencies from the repository root:

```bash
npm install
```

---

## Environment Configuration

Never commit `.env` files or real credentials. Create local `.env` files from the provided templates:

1. **Backend (`backend/.env`):** copy `backend/.env.example` to `backend/.env` and configure:
   ```dotenv
   PORT=5000
   NODE_ENV=development
   MONGO_URI=mongodb://127.0.0.1:27017/eventease
   JWT_SECRET=<at-least-32-character-random-secret>
   JWT_EXPIRES_IN=1d
   CORS_ORIGIN=http://localhost:5173
   # TRUST_PROXY_HOPS=1
   # AUTH_RATE_LIMIT_MAX=20

   ADMIN_NAME=EventEase Admin
   ADMIN_EMAIL=admin@example.com
   ADMIN_PASSWORD=ReplaceWithStrongAdminPassword1
   ```
   Generate a secure random `JWT_SECRET` (at least 32 characters; placeholder strings and secrets under 32 characters are rejected at startup):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. **Frontend (`frontend/.env`):** copy `frontend/.env.example` to `frontend/.env`:
   ```dotenv
   VITE_API_BASE_URL=http://localhost:5000/api
   ```

---

## MongoDB Setup

EventEase runtime (`backend/src/server.ts`) requires a persistent MongoDB connection specified by `MONGO_URI` and never falls back to in-memory storage.

1. Start MongoDB locally (or point `MONGO_URI` to your running MongoDB instance/replica set), for example using a local MongoDB service on `mongodb://127.0.0.1:27017/eventease`.
2. Verify Mongoose indexes and collections are created cleanly when the backend starts or during admin seeding.

---

## Running the Application

### Start Backend
Development mode (hot reload via `tsx watch`):
```bash
npm run dev:backend
```
Or compiled production start:
```bash
npm run build:backend
npm run start --workspace=backend
```

### Start Frontend
Development mode (Vite dev server on `http://localhost:5173`):
```bash
npm run dev:frontend
```
Or preview the compiled production bundle:
```bash
npm run build:frontend
npm run preview --workspace=frontend
```

### Seed Admin Account
Admin accounts cannot be created via public registration (`POST /api/auth/register` always assigns `"user"`). Provision an admin account out-of-band using `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `backend/.env`:
```bash
npm run seed:admin --workspace=backend
```

---

## Test, Build & Typecheck Commands

All commands below match root [package.json](./package.json) and workspace scripts:

```bash
# Run all backend and frontend test suites
npm test

# Run backend Jest + Supertest suites (16 suites, 153 tests)
npm run test:backend

# Run frontend Vitest + React Testing Library suites (9 files, 33 tests)
npm run test:frontend

# Run strict TypeScript typechecking across both workspaces
npm run typecheck

# Build both backend (tsc) and frontend (tsc -b && vite build)
npm run build

# Security vulnerability audits
npm audit --omit=dev
npm audit
```

---

## API Endpoint Overview

| Method & Path | Auth / Role | Purpose |
|---|---|---|
| `GET /api/health` | Public | Service health metadata (`200 OK`) |
| `POST /api/auth/register` | Public (rate-limited) | Register standard `"user"` account, returns `{ token, user }` (`201`) |
| `POST /api/auth/login` | Public (rate-limited) | Authenticate credentials, returns `{ token, user }` (`200`) |
| `GET /api/events` | Public | List upcoming events sorted ascending with pagination (`200`) |
| `GET /api/events/search` | Public | Filter upcoming events (`name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, pagination) |
| `POST /api/events` | `admin` | Create new event with unique `eventCode` (`201`) |
| `PUT /api/events/:id` | `admin` | Update allowed event fields (`200`) |
| `DELETE /api/events/:id` | `admin` | Delete event by ID (`200`) |
| `POST /api/events/:id/add-seats` | `admin` | Atomically increment `availableSeats` (`200`) |
| `POST /api/events/:id/book` | Authenticated (`user` / `admin`) | Atomically reserve seats and create booking with price snapshot (`201`) |
| `GET /api/bookings/me` | Authenticated | List authenticated user's bookings with embedded event details (`200`) |
| `POST /api/bookings/:id/cancel` | Authenticated owner | Cancel own future confirmed booking once and restore seats (`200`) |

All unmatched `/api/*` routes return JSON `404` `{ error: { code: "NOT_FOUND", message: "Route not found" } }`.

---

## Authentication, Booking Lifecycle & Security

### Authentication & Authorization
- Passwords are hashed using `bcryptjs` (default 10 rounds; never stored or returned in plaintext).
- Tokens are signed and verified using `HS256` exclusively (`algorithm: 'HS256'` / `algorithms: ['HS256']`), embedding only `{ userId, role }`.
- `requireRole('admin')` enforces `"admin"` access on event creation, update, deletion, and seat additions.
- Public `POST /api/auth/register` ignores any client-supplied role and enforces `"user"`.

### Booking Lifecycle & Seat Restoration
1. **Reserve:** `MongoEventInventoryRepository.reserveSeats` executes an atomic conditional `EventModel.findOneAndUpdate` requiring `dateTime > now` and `availableSeats >= tickets`.
2. **Snapshot:** `BookingService` stores `unitPriceSnapshot` from the reserved event and rounds `totalPrice = Math.round(tickets * unitPriceSnapshot * 100) / 100`. Subsequent price changes never mutate prior bookings.
3. **Failure Compensation:** If saving the `Booking` document fails in-process, `BookingService` executes a single-guarded `restoreSeats` call.
4. **Cancel:** `BookingService.cancelBooking` verifies ownership (`booking.userId === userId`) and checks `event.dateTime > now`, then runs `BookingModel.findOneAndUpdate({ _id, userId, status: 'confirmed' }, { $set: { status: 'cancelled' } })` so only one concurrent cancellation request wins and restores `availableSeats`.

### Security Measures
- **HTTP Headers:** `helmet` enabled with `crossOriginResourcePolicy: { policy: 'cross-origin' }` and `contentSecurityPolicy: false` for JSON API compatibility alongside `cors({ origin })`.
- **Rate Limiting:** `express-rate-limit` (`AUTH_RATE_LIMIT_MAX`, default 20 per 15 minutes per IP; `TRUST_PROXY_HOPS` configurable) guards `/api/auth/register` and `/api/auth/login` returning JSON `429` `RATE_LIMIT_EXCEEDED`.
- **Secret Hygiene:** `getJwtSecret()` rejects missing, whitespace-only, placeholder, and `< 32`-character secrets without logging secret values.
- **Query Safety:** Regex filters escape metacharacters before querying Mongoose (`escapeRegex`).

---

## Known Limitations

1. **Standalone Multi-Document Crash Window:** Because seat inventory (`events`) and bookings (`bookings`) live in separate collections and update via standalone-compatible conditional `findOneAndUpdate` calls rather than replica-set multi-document transactions, an abrupt process crash strictly between the inventory write and booking write could leave seat counts out of sync until reconciled.
2. **Browser Token Storage:** The frontend stores the session JWT in `localStorage` (`eventease_token`), which makes authenticated SPA tabs work across reloads but assumes strict XSS prevention (an HTTP-only cookie architecture would further harden token storage).
3. **Development-Only Audit Advisories:** Production dependencies have `0` vulnerabilities (`npm audit --omit=dev`). `npm audit` reports `18` moderate dev-only advisories inside `jest@30.5.2`'s transitive `glob`/`minimatch` chain because no semver-compatible upstream Jest patch currently exists.
4. **External Chat Transcript Pending (If Applicable):** [prompts/antigravity-transcript.jsonl](./prompts/antigravity-transcript.jsonl) preserves the complete unedited Antigravity session history, and [prompts/01-setup-and-planning.md](./prompts/01-setup-and-planning.md) covers Phase 0 prompts. Any separate external chat logs (e.g., ChatGPT drafting threads referenced during Phase 0) are not present in `prompts/`.

---

## Screenshots

Genuine screenshots captured during live MongoDB Atlas + browser end-to-end verification:

- **Login Page (Desktop 1280×800 with Error Alert Validation):** [01-login-page.png](./docs/screenshots/01-login-page.png)
- **Upcoming Events Dashboard (Desktop 1280×800):** [02-events-dashboard.png](./docs/screenshots/02-events-dashboard.png)
- **My Bookings View (Desktop 1280×800):** [03-my-bookings.png](./docs/screenshots/03-my-bookings.png)
- **Admin Event Management Dashboard (Desktop 1280×800):** [04-admin-dashboard.png](./docs/screenshots/04-admin-dashboard.png)
- **Upcoming Events Dashboard (Mobile 375×812 Responsive):** [05-mobile-events.png](./docs/screenshots/05-mobile-events.png)

---

## My AI Usage

This project was built interactively using the **Antigravity AI coding assistant** (complete unedited interaction log preserved verbatim in [prompts/antigravity-transcript.jsonl](./prompts/antigravity-transcript.jsonl)).

### How AI Assisted
- **Architecture & Planning:** Drafted the layered monorepo structure (`domain`, `application`, `infrastructure`, `presentation`, and feature-scoped React SPA) in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) after workspace inspection.
- **Strict TDD Authoring (Red → Green → Refactor):** Wrote failing unit, integration, contract, and UI test suites prior to implementing production code across Phases 0–8, capturing actual failing runs before implementing minimal fixes.
- **Debugging & Migration:** Diagnosed Mongoose 9 breaking type change (`FilterQuery` → `QueryFilter`), `mongodb@7.x` dynamic `os` adapter failure under Jest's CommonJS VM (`runtimeAdapters: { os }`), Mongoose `new: true` deprecation warnings (`returnDocument: 'after'`), React `act(...)` teardown warnings in `auth.test.tsx`, and UTC `YYYY-MM-DD` date-range boundary truncation.
- **Security & Dependency Remediation:** Audited production vs. development dependency trees, resolved critical runtime `mongodb` advisories by upgrading to `mongoose@9.13.4`, added `helmet`, `express-rate-limit`, `HS256` algorithm pinning, 32-character secret enforcement, and 2-decimal booking price rounding.
- **Documentation:** Authored and synchronized technical specs (`docs/api-spec.md`, `docs/architecture.md`, `docs/data-model.md`, `docs/testing-strategy.md`, `docs/submission-checklist.md`) directly from inspected source files.

### Developer Decisions, Reviews & Verification
- Reviewed and enforced core assessment invariants at every phase gate (notably `"admin"`-only mutations rather than organizer roles, exact REST endpoint paths, price snapshot retention, and prohibiting `mongodb-memory-server` in production runtime).
- Maintained strict Git hygiene (reviewing every commit before publishing and excluding `.env` secrets and build artifacts) and preserved raw AI prompts verbatim rather than summarizing them.
- **Note on Responsibility:** All code, automated tests (`jest`, `vitest`, `tsc`, `vite build`, `npm audit`), live MongoDB Atlas + browser end-to-end verification, UI screenshot capture, and repository publication to https://github.com/divyanshusinghtiwari/EventEase were reviewed and verified under developer oversight.

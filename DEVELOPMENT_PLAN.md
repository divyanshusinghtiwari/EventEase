# EventEase — Development Plan & Architecture

> **Project:** EventEase – Event Ticket Booking System  
> **Approach:** Incremental delivery driven strictly by **Test-Driven Development (Red → Green → Refactor)**  
> **Environment Verified:** Node.js `v24.14.0`, npm `11.9.0`, Git `2.53.0.windows.1`  
> **Status:** Phases 0–9 implemented and verified against automated suites (`153` backend tests, `33` frontend tests, `0` prod vulnerabilities); live persistent MongoDB E2E verification, screenshots, and Git commit/push pending final review.

---

## 1. Guiding Principles & Constraints

1. **Fresh Repository:** Built completely from scratch with clean architecture and modular boundaries.
2. **Strict TDD (Red → Green → Refactor):**
   - **Red:** Write failing unit/integration/UI tests first that define expected behavior and edge cases.
   - **Green:** Write minimal, clean production code required to satisfy the tests.
   - **Refactor:** Improve structure, naming, and separation of concerns while keeping all tests green.
3. **Incremental Delivery:** Implement one milestone at a time; audit and verify tests after each phase.
4. **No Fake Reports:** Only report tests, builds, or audits as passing after running the real commands and observing exit code `0`.
5. **AI Transparency:** Preserve original AI interaction history verbatim in `prompts/` without fabrication or silent summarization.
6. **Security & Hygiene:** Never commit `.env` files, secrets, passwords, or API keys. Commit only `.env.example` templates.
7. **Database Persistence:** Runtime connects to persistent MongoDB via `MONGO_URI`. `mongodb-memory-server` is strictly restricted to automated tests.
8. **Git Discipline:** Never run destructive commands, commit, bundle, or push without explicit confirmation.

---

## 2. Implemented Monorepo Folder Architecture

```text
EventEase/
├── .gitignore                        # Ignores node_modules, dist, .env*, coverage, logs
├── .env.example                      # Top-level environment template
├── package.json                      # npm workspaces root scripts
├── README.md                         # Setup, scripts, security notes, My AI Usage
├── DEVELOPMENT_PLAN.md               # Phased TDD roadmap & completion status
│
├── backend/                          # Node.js + Express + TypeScript API
│   ├── package.json
│   ├── tsconfig.json
│   ├── jest.config.cjs
│   ├── .env.example                  # PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES_IN, CORS_ORIGIN, ADMIN_*
│   ├── src/
│   │   ├── domain/
│   │   │   ├── entities/             # User, Event, Booking & public mappers
│   │   │   ├── errors/               # AppError, ValidationError, UnauthorizedError, ForbiddenError, ConflictError, NotFoundError
│   │   │   └── repositories/         # IUserRepository, IEventRepository, IEventInventoryRepository, IBookingRepository
│   │   ├── application/
│   │   │   ├── services/             # AuthService, EventService, BookingService, SeatInventoryService
│   │   │   ├── ports/                # IPasswordHasher, ITokenService
│   │   │   └── validators/           # authValidators, eventValidators, bookingValidators
│   │   ├── infrastructure/
│   │   │   ├── config/               # env.ts (runtime env & >=32-char JWT_SECRET check)
│   │   │   ├── database/             # Mongoose models, repositories, eventMapper, mongoErrors, seedAdmin, seedAdminCli
│   │   │   └── security/             # BcryptPasswordHasher, JwtTokenService (HS256), EnvJwtTokenService
│   │   ├── presentation/
│   │   │   ├── controllers/          # AuthController, EventController, BookingController
│   │   │   ├── middlewares/          # authMiddleware, roleMiddleware, rateLimitMiddleware, errorMiddleware
│   │   │   ├── routes/               # healthRoutes, authRoutes, eventRoutes, bookingRoutes
│   │   │   ├── types/                # Express Request.user augmentation
│   │   │   └── app.ts                # Express app factory (Helmet, CORS, routes, /api 404 JSON envelope, errorMiddleware)
│   │   └── server.ts                 # Persistent MongoDB connection & HTTP server entrypoint
│   └── tests/
│       ├── unit/                     # 8 Jest unit suites
│       ├── integration/              # 8 Jest + Supertest + mongodb-memory-server integration suites
│       └── helpers/                  # mongoTestHelper.ts
│
├── frontend/                         # React + TypeScript + Vite + Tailwind CSS
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── vitest.config.ts
│   ├── index.html
│   ├── .env.example                  # VITE_API_BASE_URL
│   ├── src/
│   │   ├── api/                      # client.ts (ApiError, unauthorized handler), endpoints.ts
│   │   ├── components/               # Navbar, ProtectedRoute, StatusFeedback
│   │   ├── context/                  # AuthContext
│   │   ├── features/
│   │   │   ├── auth/                 # authValidation.ts
│   │   │   └── events/               # EventCard.tsx
│   │   ├── pages/                    # EventsPage, LoginPage, RegisterPage, MyBookingsPage, AdminEventsPage
│   │   ├── types/                    # api.ts
│   │   ├── index.css
│   │   ├── App.tsx                   # AppRoutes + BrowserRouter
│   │   └── main.tsx
│   └── tests/
│       ├── unit/                     # App.test.tsx, accessibilityAndSharedUi.test.tsx
│       ├── integration/              # 7 Vitest + React Testing Library integration suites
│       ├── helpers/                  # mockApi.ts
│       └── setup.ts
│
├── tests/                            # Top-level cross-stack placeholders (.gitkeep)
│
├── docs/
│   ├── architecture.md
│   ├── data-model.md
│   ├── api-spec.md
│   ├── testing-strategy.md
│   └── submission-checklist.md
│
└── prompts/
    ├── README.md
    ├── antigravity-transcript.jsonl  # Complete unedited Antigravity JSONL export
    └── 01-setup-and-planning.md      # Phase 0 verbatim prompts and responses
```

---

## 3. Core Domain Model & Business Rules Implemented

### Roles
- `"user"` (default attendee role): Browse/search upcoming events, book tickets, view own bookings, cancel own future confirmed bookings.
- `"admin"` (provisioned strictly out-of-band via `npm run seed:admin --workspace=backend`): Exclusive permission for `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, and `POST /api/events/:id/add-seats`.

### Implemented Entities
- **User:** `id`, `name`, `email` (unique lowercase), `passwordHash`, `role` (`"user" | "admin"`), `createdAt`, `updatedAt`.
- **Event:** `id`, `eventCode` (unique uppercase), `name`, `venue`, `category`, `dateTime`, `ticketPrice` (`>= 0`), `availableSeats` (integer `>= 0`), `createdAt`, `updatedAt`.
- **Booking:** `id`, `userId`, `eventId`, `tickets` (positive integer `>= 1`), `unitPriceSnapshot`, `totalPrice` (rounded to 2 decimal places), `bookedAt`, `status` (`"confirmed" | "cancelled"`), `createdAt`, `updatedAt`.

### Business Invariants Verified by Automated Tests
1. Unique case-normalized `eventCode` enforced at service and MongoDB unique index levels (`11000` → `409 Conflict`).
2. Admin-only mutations enforced server-side with `requireRole('admin')` (`403 Forbidden` for normal users, `401 Unauthorized` unauthenticated).
3. Positive integer validation for `tickets` and `seats` (`400 Bad Request` on floats, `0`, negatives, or non-numbers).
4. Overselling & negative stock prevented via atomic conditional `EventModel.findOneAndUpdate` (`availableSeats >= tickets` and `dateTime > now`).
5. Past-event bookings (`dateTime <= now`) rejected (`400 Bad Request`).
6. Price snapshots preserved in `unitPriceSnapshot` and `totalPrice` even after later admin event price edits.
7. Ownership enforced for `GET /api/bookings/me` and `POST /api/bookings/:id/cancel` (`403 Forbidden` when non-owners attempt cancellation; admin role does not bypass ownership).
8. Double cancellation prevented via atomic conditional `BookingModel.findOneAndUpdate({ _id, userId, status: 'confirmed' }, { $set: { status: 'cancelled' } })`, ensuring seats are restored at most once.

---

## 4. Completed Phases (Phases 0–9)

| Phase | Scope | Key Deliverables & Verified Results | Status |
|---|---|---|---|
| **Phase 0** | Bootstrap & Smoke TDD | npm workspaces, TypeScript configs, Jest/Vitest setup, `.gitignore`, `.env.example`, `GET /api/health`, smoke tests (`1` backend + `1` frontend). | **Complete** |
| **Phase 1** | Backend Auth & RBAC | `UserModel`, `MongoUserRepository`, `BcryptPasswordHasher`, `JwtTokenService`, `AuthService`, `/api/auth/register` & `/login`, `authMiddleware`, `requireRole('admin')`, `seedAdmin` CLI. Passed security audit. | **Complete** |
| **Phase 2** | Event Management & Search | `EventModel`, `MongoEventRepository`, `EventService`, `/api/events` CRUD & `/api/events/search` filters, pagination, duplicate index conflict handling. | **Complete** |
| **Phase 3** | Booking & Seat Inventory | `BookingModel`, `MongoBookingRepository`, `MongoEventInventoryRepository`, `BookingService`, `SeatInventoryService`, `/book`, `/bookings/me`, `/cancel`, `/add-seats`, concurrency & compensation tests (`79` -> `134` backend tests). | **Complete** |
| **Phase 4** | Frontend SPA (TDD) | `AuthContext`, typed `api/client.ts` & `endpoints.ts`, `EventsPage`, `EventCard`, `MyBookingsPage`, `AdminEventsPage`, `LoginPage`, `RegisterPage`, `Navbar`, `ProtectedRoute`, `StatusFeedback` (`7` files, `19` tests). | **Complete** |
| **Phase 5** | Full-Stack Contract Integration | JSON `404` fallback for unmatched `/api/*`, `registerUnauthorizedHandler` on authenticated `401`, complete 7-field Admin edit form, `contractAndLifecycle.test.ts`, `apiContract.test.ts`, `sessionAndAdminContract.test.tsx`. | **Complete** |
| **Phase 6** | Security & Readiness Audit | Read-only security, persistence, inventory, frontend, docs, and dependency audit identifying critical `mongodb` driver advisories, missing Helmet/rate-limit, secret strength check, HS256 pinning, decimal rounding, Mongoose `new: true` warnings, `act()` warning, admin pagination, and inclusive `endDate`. | **Complete** |
| **Phase 7** | Security & Reliability Remediation | Upgraded to `mongoose@9.13.4` (`mongodb@7.9.1`, `0` prod vulnerabilities), `mongodb-memory-server@12.0.0`, `jest@30.5.2`, `vitest@5.1.2`; added `helmet@9`, `express-rate-limit@8` on `/auth/login` & `/auth/register`, 32-char `JWT_SECRET` check, `HS256` pinning, 2-decimal `totalPrice` rounding (`149` backend + `32` frontend tests). | **Complete** |
| **Phase 8** | Code Quality, Queries & Cleanup | Migrated all 5 `findOneAndUpdate` calls to `returnDocument: 'after'` (`0` Mongoose warnings), synchronized `auth.test.tsx` (`0` React `act()` warnings), added pagination & search filters to `AdminEventsPage`, added UTC-safe inclusive `YYYY-MM-DD` `endDate` filtering (`153` backend + `33` frontend tests). | **Complete** |
| **Phase 9** | Documentation & Submission Audit | Finalized `README.md` + My AI Usage, updated `DEVELOPMENT_PLAN.md`, `docs/*`, checked `.env.example` & secrets hygiene, audited `prompts/`, created `docs/submission-checklist.md`. | **Complete** |

---

## 5. Current Security Audit & Verification Snapshot

- **Backend tests (`npm run test:backend`):** `16` suites passed, `153` tests passed (exit `0`) against `mongodb-memory-server` (`8 unit`, `8 integration`).
- **Frontend tests (`npm run test:frontend`):** `9` files passed, `33` tests passed (exit `0`) against Vitest + React Testing Library with mocked `fetch`.
- **Typecheck (`npm run typecheck`) & Build (`npm run build`):** Both exit `0`.
- **Production dependency audit (`npm audit --omit=dev`):** **`0` vulnerabilities** (exit `0`).
- **Full workspace dependency audit (`npm audit`):** **`18` moderate** dev-only vulnerabilities (`0` critical, `0` high) strictly under `jest@30.5.2` → `glob <=14.0.5` / `minimatch 7.0.0 - 11.0.7`. Left unchanged without `--force` because `jest@30.5.2` is the latest release on npm and patched `glob >=15` is semver-major outside Jest's declared peer/dependency range.

---

## 6. Remaining Limitations & Pending Submission Tasks

- **Live Persistent MongoDB End-to-End Test:** Runtime `server.ts` connects exclusively to `MONGO_URI`, and schema/index/concurrency tests passed on `mongodb-memory-server`, but a manual smoke + booking walkthrough against a live persistent `mongod` instance and live browser UI has **not yet been executed** (`NOT VERIFIED`).
- **Live Screenshots:** No live UI screenshots have been captured yet (`PENDING`).
- **Standalone Multi-Document Crash Window:** Event inventory decrement/restoration and booking write/update occur on two separate collections without replica-set multi-document ACID transactions.
- **External AI Chat Logs (if used):** `prompts/antigravity-transcript.jsonl` preserves the complete Antigravity session; separate external chat logs (e.g. ChatGPT prompt drafting referenced in Phase 0) are not present in `prompts/`.
- **Git Commit / Bundle / Push:** Workspace remains uncommitted (`0` commits on `master`, `0` remotes) awaiting final developer review and attribution confirmation.

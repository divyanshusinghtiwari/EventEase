# EventEase Architecture

## Overview

EventEase is organized as an **npm workspaces monorepo** separating the Express + TypeScript Clean Architecture backend (`backend/`) from the React + Vite + Tailwind CSS SPA (`frontend/`).

---

## Backend Clean Architecture (`backend/src/`)

### 1. Domain Layer (`backend/src/domain/`)
Framework-independent business rules, entities, error abstractions, and repository interfaces:
- **Entities & Public Mappers:**
  - `entities/User.ts` (`User`, `PublicUser`, `UserRole: 'user' | 'admin'`, `toPublicUser`)
  - `entities/Event.ts` (`Event`, `PublicEvent`, `CreateEventInput`, `UpdateEventInput`, `toPublicEvent`)
  - `entities/Booking.ts` (`Booking`, `BookingWithEvent`, `PublicBooking`, `PublicBookingWithEvent`, `BookingStatus`, `toPublicBooking`, `toPublicBookingWithEvent`)
- **Errors (`errors/AppErrors.ts`):** `AppError`, `ValidationError` (`400`), `UnauthorizedError` (`401`), `ForbiddenError` (`403`), `ConflictError` (`409`), `NotFoundError` (`404`).
- **Repository Interfaces (`repositories/`):** `IUserRepository`, `IEventRepository`, `IEventInventoryRepository`, `IBookingRepository`.

### 2. Application Layer (`backend/src/application/`)
Use-case orchestration, input validation, and security port abstractions:
- **Ports (`ports/`):** `IPasswordHasher`, `ITokenService`.
- **Services (`services/`):**
  - `AuthService`: registration (`role: 'user'` enforced), credential verification, unified error messages.
  - `EventService`: event creation, upcoming chronological pagination, combined search, updates, deletion.
  - `BookingService`: atomic seat reservation, 2-decimal `totalPrice` rounding, compensation on write error, ownership-verified cancellation, personal history retrieval.
  - `SeatInventoryService`: admin seat increment (`addSeats`).
- **Validators (`validators/`):** `authValidators.ts`, `eventValidators.ts` (including UTC `YYYY-MM-DD` start/end boundary expansion and calendar validation), `bookingValidators.ts` (`validateMongoObjectId`, positive integer checks).

### 3. Infrastructure Layer (`backend/src/infrastructure/`)
Concrete technology adapters:
- **Config (`config/env.ts`):** `getJwtSecret()` enforces non-empty, non-placeholder, minimum 32-character `JWT_SECRET` without logging the secret; `loadRuntimeEnv()` requires `MONGO_URI`.
- **Database (`database/`):**
  - Mongoose 9 models (`UserModel`, `EventModel`, `BookingModel`).
  - Repositories (`MongoUserRepository`, `MongoEventRepository`, `MongoEventInventoryRepository`, `MongoBookingRepository`) using Mongoose `QueryFilter` and `returnDocument: 'after'` on `findOneAndUpdate`/`findByIdAndUpdate`, with regex escaping (`escapeRegex`) and duplicate key mapping (`isMongoDuplicateKeyError`).
  - Out-of-band admin seeding (`seedAdmin.ts`, `seedAdminCli.ts`).
- **Security (`security/`):**
  - `BcryptPasswordHasher` (`bcryptjs`).
  - `JwtTokenService` / `EnvJwtTokenService` pinning `HS256` during both `sign` and `verify`.

### 4. Presentation Layer (`backend/src/presentation/`)
HTTP boundary:
- `app.ts`: Express factory configuring optional `trust proxy` hops (`TRUST_PROXY_HOPS`), `helmet` (`contentSecurityPolicy: false`, `crossOriginResourcePolicy: { policy: 'cross-origin' }`), `cors`, `express.json()`, routes (`/api`, `/api/auth`, `/api/events`, `/api/bookings`), `/api` 404 JSON fallback, and `errorMiddleware`.
- `middlewares/`: `createAuthMiddleware`, `requireRole('admin')`, `createAuthRateLimiter()` (`express-rate-limit`), and `errorMiddleware`.
- `controllers/` & `routes/`: thin HTTP request/response handlers (`AuthController`, `EventController`, `BookingController`).
- `server.ts`: connects strictly to persistent MongoDB via `MONGO_URI` (`env.mongoUri`) and binds the HTTP port; never uses `mongodb-memory-server`.

---

## Inventory Concurrency & Consistency Model

### Design Choice: Standalone-Compatible Atomic Conditional Updates
- Standard standalone MongoDB deployments do not support multi-document ACID transactions (replica sets or `mongos` are required). Rather than failing on standalone MongoDB deployments, EventEase relies on single-document atomic conditional updates (`findOneAndUpdate`).

### Verified Guarantees (Tested Under Concurrency & Single-Write Failures)
1. **No Overselling or Negative Inventory (`reserveSeats`):**
   - `EventModel.findOneAndUpdate({ _id: eventId, dateTime: { $gt: now }, availableSeats: { $gte: tickets } }, { $inc: { availableSeats: -tickets } }, { returnDocument: 'after' })`
   - MongoDB evaluates the predicate and `$inc` atomically per document, guaranteeing `availableSeats` never becomes negative and parallel booking bursts cannot exceed available inventory.
2. **In-Process Write Failure Compensation (`BookingService.bookTickets`):**
   - If `bookingRepository.create` fails with an in-process exception, a `compensated` flag ensures `restoreSeats` runs once to return reserved seats.
3. **Price Snapshot Immutability:**
   - `unitPriceSnapshot` copies `reservedEvent.ticketPrice` at booking time, and `totalPrice` is rounded to 2 decimal places (`Math.round(tickets * unitPriceSnapshot * 100) / 100`). Later event edits never rewrite historical bookings.
4. **Single-Restoration Cancellation (`cancelConfirmedById`):**
   - After ownership and future-date checks, `BookingModel.findOneAndUpdate({ _id: bookingId, userId, status: 'confirmed' }, { $set: { status: 'cancelled' } }, { returnDocument: 'after' })` succeeds for at most one caller. Losing concurrent requests receive `null` (`409 Conflict`) and never execute `restoreSeats`.

### Known Architectural Limitation (Cross-Collection Crash Window)
- Because decrementing `events.availableSeats` and inserting into `bookings` (and likewise cancelling a booking and restoring `events.availableSeats`) are two separate MongoDB operations across two collections, an abrupt process termination (`SIGKILL`/power loss) strictly between those two writes leaves inventory out of sync with bookings until reconciled.
- **Mitigation Path:** Deploying MongoDB as a replica set and wrapping both collection writes inside a Mongoose `ClientSession` transaction closes this crash window if full multi-document ACID atomicity is required in production.

---

## Frontend Architecture (`frontend/src/`)

- `api/client.ts`: `fetch` wrapper reading `VITE_API_BASE_URL` (default `http://localhost:5000/api`), attaching `Authorization: Bearer <token>`, parsing `{ error: { code, message } }` into `ApiError`, and invoking `registerUnauthorizedHandler` on authenticated `401` responses.
- `api/endpoints.ts`: typed `authApi`, `eventsApi`, and `bookingsApi` modules matching backend contracts.
- `context/AuthContext.tsx`: manages `localStorage` session persistence (`eventease_token`, `eventease_user`) and registers cleanup/redirect-to-`/login` on expired-token `401` errors without disturbing public `401` or `403`/`404`/`409`/`500` responses.
- `components/`: `Navbar` (mobile toggle & role-aware links), `ProtectedRoute` (`requireAdmin`), and `StatusFeedback` (`LoadingSpinner`, `ErrorAlert`, `SuccessAlert`).
- `pages/` & `features/`:
  - `EventsPage` & `EventCard`: search filters (`name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`), pagination, ticket booking, pending-submit guard.
  - `LoginPage` & `RegisterPage`: client validation using `authValidation.ts`.
  - `MyBookingsPage`: booking history list and explicit cancellation confirmation step.
  - `AdminEventsPage`: admin CRUD (full 7-field create & edit forms), `add-seats`, filter bar, and paginated event list.

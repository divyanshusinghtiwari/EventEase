# EventEase API Specification

> Base URL: `/api` (CORS enabled for `CORS_ORIGIN`, default `http://localhost:5173`; security headers applied via `helmet`)

---

## Error Response Envelope

All `/api/*` errors — including unmatched `/api/*` routes (`404 NOT_FOUND`) and malformed JSON bodies (`400 INVALID_JSON`) — return JSON in the shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error message"
  }
}
```

| HTTP Status | Error `code` | Typical Cause |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Invalid inputs, invalid ObjectId, invalid query filters, past event booking/cancel |
| `400` | `INVALID_JSON` | Malformed JSON request payload |
| `401` | `UNAUTHORIZED` | Missing/invalid/expired/wrong-alg Bearer JWT or invalid login credentials |
| `403` | `FORBIDDEN` | Non-admin accessing admin route or non-owner cancelling another user's booking |
| `404` | `NOT_FOUND` | Missing resource or unmatched `/api/*` route (`"Route not found"`) |
| `409` | `CONFLICT` | Duplicate email, duplicate `eventCode`, insufficient seats, already cancelled booking |
| `429` | `RATE_LIMIT_EXCEEDED` | Auth rate limit exceeded on `/api/auth/login` or `/api/auth/register` |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server error (stack traces withheld from responses) |

Routes outside `/api` are not mounted by the API router and fall through to default Express handling.

---

## Health

### `GET /api/health`
- **Auth:** Public
- **Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "eventease-backend",
    "timestamp": "2026-12-11T12:00:00.000Z"
  }
  ```

---

## Authentication

### Password & Input Validation Rules (`authValidators.ts`)
- `name`: Required trimmed string, 2–100 characters.
- `email`: Required valid email address (trimmed and normalized to lowercase).
- `password`: Required string, 8–128 characters, containing at least:
  - 1 uppercase letter (`A-Z`)
  - 1 lowercase letter (`a-z`)
  - 1 numeric digit (`0-9`)

### `POST /api/auth/register`
- **Auth:** Public (rate-limited: `AUTH_RATE_LIMIT_MAX`, default 20 requests per 15-minute window per IP)
- **Request Body:** `{ "name": string, "email": string, "password": string }`
- **Behavior:** Always assigns `role: "user"`; client-supplied `role` values are ignored. Admin accounts can only be seeded out-of-band via `npm run seed:admin --workspace=backend`.
- **Responses:**
  - `201 Created`: `{ "token": string, "user": { "id": string, "name": string, "email": string, "role": "user", "createdAt": string } }` (never exposes `passwordHash`)
  - `400 Bad Request`: missing fields, invalid email, or weak/invalid password
  - `409 Conflict`: email already registered (enforced via repository check and MongoDB unique index `11000`)
  - `429 Too Many Requests`: `RATE_LIMIT_EXCEEDED`

### `POST /api/auth/login`
- **Auth:** Public (rate-limited: same `AUTH_RATE_LIMIT_MAX` policy)
- **Request Body:** `{ "email": string, "password": string }`
- **Responses:**
  - `200 OK`: `{ "token": string, "user": { "id": string, "name": string, "email": string, "role": "user" | "admin", "createdAt": string } }`
  - `400 Bad Request`: missing email/password or invalid email format
  - `401 Unauthorized`: `"Invalid email or password"` (unified message for unknown email and wrong password)
  - `429 Too Many Requests`: `RATE_LIMIT_EXCEEDED`

### Middleware & JWT Security
- Protected endpoints require `Authorization: Bearer <jwt>`.
- Tokens are signed and verified using `HS256` exclusively (`JwtTokenService`), embedding `{ userId, role }`.
- `getJwtSecret()` requires `JWT_SECRET` at runtime to be configured, non-placeholder, and `>= 32` characters.
- Admin-only endpoints require `requireRole('admin')` (`req.user.role === "admin"`).

---

## Events

### Event Representation & Validation (`eventValidators.ts`)
- **Public Event DTO:** `{ "id", "eventCode", "name", "venue", "category", "dateTime", "ticketPrice", "availableSeats", "createdAt", "updatedAt" }` (excludes `_id` and `__v`).
- `eventCode`: Required trimmed string, 2–40 chars, normalized uppercase, unique across events.
- `name`: Required trimmed string, 2–150 chars.
- `venue`: Required trimmed string, 2–150 chars.
- `category`: Required trimmed string, 2–80 chars.
- `dateTime`: Required valid date/ISO string strictly in the future (`> now`).
- `ticketPrice`: Required finite number `>= 0`.
- `availableSeats`: Required integer `>= 0`.

### `POST /api/events` (**`admin` only**)
- **Auth:** `Bearer` token + `role === "admin"`
- **Request Body:** `{ eventCode, name, venue, category, dateTime, ticketPrice, availableSeats }`
- **Responses:** `201 Created` `{ event }`, `400` validation error, `401` unauthenticated, `403` non-admin, `409` duplicate `eventCode`.

### `GET /api/events`
- **Auth:** Public
- **Query Parameters:**
  - `page`: optional positive integer (`>= 1`, default `1`)
  - `limit`: optional positive integer (`1..100`, default `10`)
- **Behavior:** Returns upcoming events (`dateTime > now`) sorted ascending by `dateTime`.
- **Response (`200 OK`):**
  ```json
  {
    "events": [ ... ],
    "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 }
  }
  ```

### `GET /api/events/search`
- **Auth:** Public
- **Query Parameters (all optional):**
  - `name`, `venue`, `category`: trimmed substrings matched case-insensitively with regex escaping (`escapeRegex`)
  - `startDate`, `endDate`: ISO datetime or `YYYY-MM-DD` date-only string. Date-only values validate calendar correctness in UTC and expand inclusively (`startDate` → `00:00:00.000Z`, `endDate` → `23:59:59.999Z`); explicit ISO timestamps preserve exact instants.
  - `minPrice`, `maxPrice`: finite non-negative numbers (`>= 0`)
  - `page` (default `1`), `limit` (default `10`, max `100`)
- **Validation (`400 Bad Request`):** Rejects invalid dates (including calendar rollovers like `2027-02-30`), `startDate > endDate`, negative/non-numeric prices, `minPrice > maxPrice`, or invalid pagination.
- **Response (`200 OK`):** `{ events, pagination: { page, limit, total, totalPages } }` (still excludes past events `dateTime <= now`).

### `PUT /api/events/:id` (**`admin` only**)
- **Auth:** `Bearer` token + `role === "admin"`
- **Request Body:** Non-empty subset of `{ eventCode, name, venue, category, dateTime, ticketPrice, availableSeats }`.
- **Responses:** `200 OK` `{ event }`, `400` invalid ObjectId or fields, `401`, `403`, `404` missing event, `409` duplicate `eventCode`.

### `DELETE /api/events/:id` (**`admin` only**)
- **Auth:** `Bearer` token + `role === "admin"`
- **Responses:** `200 OK` `{ "message": "Event deleted successfully" }`, `400` invalid ObjectId, `401`, `403`, `404` missing event.

### `POST /api/events/:id/add-seats` (**`admin` only**)
- **Auth:** `Bearer` token + `role === "admin"`
- **Request Body:** `{ "seats": number }` (positive integer `>= 1`)
- **Behavior:** Atomically increments `availableSeats` via `findByIdAndUpdate(..., { $inc: { availableSeats: seats } }, { returnDocument: 'after' })`.
- **Responses:** `200 OK` `{ event }`, `400` invalid ID or non-integer/non-positive `seats`, `401`, `403`, `404` missing event.

---

## Bookings

### Booking Representation & Business Rules
- **Public Booking DTO:** `{ "id", "userId", "eventId", "tickets", "unitPriceSnapshot", "totalPrice", "bookedAt", "status", "createdAt", "updatedAt" }` (`status` is `"confirmed" | "cancelled"`). Internal DB fields `_id`, `__v`, and `passwordHash` are never returned.
- `userId` is derived strictly from `req.user.userId`; body `userId` values are ignored.
- `unitPriceSnapshot` records `event.ticketPrice` at booking time, and `totalPrice` is rounded to 2 decimal places (`Math.round(tickets * unitPriceSnapshot * 100) / 100`). Historical bookings never change if event prices change later.

### `POST /api/events/:id/book`
- **Auth:** Authenticated (`"user"` or `"admin"`)
- **Request Body:** `{ "tickets": number }` (positive integer `>= 1`)
- **Behavior:** Executes atomic conditional seat reservation (`dateTime > now` and `availableSeats >= tickets`) before inserting the `Booking` document; compensates in-process if persistence fails.
- **Responses:** `201 Created` `{ booking, event }`, `400` invalid ID/ticket quantity or past event, `401`, `404` missing event, `409 Conflict` `"Not enough available seats"`.

### `GET /api/bookings/me`
- **Auth:** Authenticated (`req.user.userId`)
- **Behavior:** Lists only bookings belonging to `req.user.userId` sorted descending by `createdAt`, embedding `event: { id, eventCode, name, venue, category, dateTime, ticketPrice, availableSeats } | null`.
- **Response (`200 OK`):** `{ bookings }`

### `POST /api/bookings/:id/cancel`
- **Auth:** Authenticated booking owner (`booking.userId === req.user.userId`)
- **Behavior:**
  - Rejects invalid ID (`400`), missing booking (`404`), non-owner caller (`403`, including admins attempting to cancel someone else's booking), missing associated event (`404`), post-start event (`400`), or already-cancelled booking (`409`).
  - Atomically flips `status` from `"confirmed"` to `"cancelled"` (`findOneAndUpdate`) so concurrent cancel requests cannot restore seats twice, then increments `event.availableSeats` by `booking.tickets`.
- **Response (`200 OK`):** `{ booking }`

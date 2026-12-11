# EventEase Data Model (MongoDB / Mongoose 9)

Runtime persistence uses MongoDB via `MONGO_URI`. `mongodb-memory-server` is used solely by Jest integration tests.

---

## Collections & Schemas

### 1. `users` (`backend/src/infrastructure/database/models/UserModel.ts`)

| Field | Type | Constraints / Behavior |
|---|---|---|
| `_id` | `ObjectId` | Primary key; mapped to public string `id` |
| `name` | `string` | Required, trimmed (`2..100` chars validated at service boundary) |
| `email` | `string` | Required, `unique: true`, `lowercase: true`, `trim: true` |
| `passwordHash` | `string` | Required bcrypt hash; never returned in `PublicUser` DTOs |
| `role` | `'user' \| 'admin'` | Required, enum `['user', 'admin']`, default `'user'` |
| `createdAt`, `updatedAt` | `Date` | Managed via Mongoose `{ timestamps: true }` |

- **Indexes:** Unique index on `email` prevents duplicate registrations including concurrent races (`11000` mapped to `ConflictError`).

---

### 2. `events` (`backend/src/infrastructure/database/models/EventModel.ts`)

| Field | Type | Constraints / Behavior |
|---|---|---|
| `_id` | `ObjectId` | Primary key; mapped to public string `id` |
| `eventCode` | `string` | Required, `unique: true`, `uppercase: true`, `trim: true` (`2..40` chars) |
| `name` | `string` | Required, `trim: true` (`2..150` chars) |
| `venue` | `string` | Required, `trim: true` (`2..150` chars) |
| `category` | `string` | Required, `trim: true` (`2..80` chars) |
| `dateTime` | `Date` | Required; validated `> now` on create and date update |
| `ticketPrice` | `number` | Required, `min: 0` |
| `availableSeats` | `number` | Required integer `>= 0` (`min: 0`) |
| `createdAt`, `updatedAt` | `Date` | Managed via Mongoose `{ timestamps: true }` |

- **Indexes:**
  - Unique index on `eventCode` (enforces unique uppercase event codes under concurrency).
  - `{ dateTime: 1 }` (upcoming queries & chronological sorting).
  - `{ category: 1, dateTime: 1 }` (category + upcoming date search).
  - `{ ticketPrice: 1 }` (price range filtering).

*(Note: No separate ticket tier subdocuments are used; single `ticketPrice` and `availableSeats` fields are authoritative.)*

---

### 3. `bookings` (`backend/src/infrastructure/database/models/BookingModel.ts`)

| Field | Type | Constraints / Behavior |
|---|---|---|
| `_id` | `ObjectId` | Primary key; mapped to public string `id` |
| `userId` | `ObjectId` (ref `User`) | Required; derived from verified JWT claims |
| `eventId` | `ObjectId` (ref `Event`) | Required; references booked `Event` |
| `tickets` | `number` | Required positive integer (`min: 1`) |
| `unitPriceSnapshot` | `number` | Required (`min: 0`); captured from `event.ticketPrice` at booking time |
| `totalPrice` | `number` | Required (`min: 0`); stored as `Math.round(tickets * unitPriceSnapshot * 100) / 100` |
| `bookedAt` | `Date` | Required booking timestamp |
| `status` | `'confirmed' \| 'cancelled'` | Required, enum `['confirmed', 'cancelled']`, default `'confirmed'` |
| `createdAt`, `updatedAt` | `Date` | Managed via Mongoose `{ timestamps: true }` |

- **Indexes:**
  - `{ userId: 1, createdAt: -1 }` (fast personal booking history lookup sorted newest-first).
  - `{ eventId: 1 }` (event reference lookups).

---

## Relationships & Inventory Consistency Guarantees

- **Relationships:**
  - One `User` → many `Booking` documents (`bookings.userId`).
  - One `Event` → many `Booking` documents (`bookings.eventId`).
  - `GET /api/bookings/me` populates `eventId` and maps `event` to `{ id, eventCode, name, venue, category, dateTime, ticketPrice, availableSeats }`, or `null` if the referenced `Event` was subsequently deleted by an admin.
- **Verified Atomic Operations (Mongoose 9 `returnDocument: 'after'`):**
  - **Seat Reservation:** `EventModel.findOneAndUpdate({ _id: eventId, dateTime: { $gt: now }, availableSeats: { $gte: tickets } }, { $inc: { availableSeats: -tickets } }, { returnDocument: 'after' })` guarantees `availableSeats` never goes negative and concurrent requests cannot oversell.
  - **Cancellation Guard:** `BookingModel.findOneAndUpdate({ _id: bookingId, userId, status: 'confirmed' }, { $set: { status: 'cancelled' } }, { returnDocument: 'after' })` guarantees at most one caller transitions a booking to `cancelled` and triggers `restoreSeats`.
  - **Seat Restoration & Addition:** Single-document `$inc` on `EventModel` (`restoreSeats`, `addSeats`).
- **Consistency Limitation:**
  - Inventory updates (`events`) and booking persistence (`bookings`) operate across two collections without multi-document transactions so the application runs on standalone MongoDB instances as well as replica sets. While `BookingService` compensates in-process write errors on booking creation, an ungraceful process crash strictly between the `events` write and `bookings` write would require external reconciliation unless converted to a replica-set `ClientSession` transaction.

import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../../src/presentation/app';
import { seedAdmin } from '../../src/infrastructure/database/seedAdmin';
import { EventModel } from '../../src/infrastructure/database/models/EventModel';
import { BookingModel } from '../../src/infrastructure/database/models/BookingModel';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('Booking & Seat Inventory Integration (Phase 3)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const testSecret = 'bookings-integration-test-secret';

  let adminToken: string;
  let userToken: string;
  let userId: string;
  let otherUserToken: string;

  const daysFromNow = (days: number): string =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  async function createFutureEvent(overrides: Record<string, unknown> = {}) {
    const app = createApp();
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `EVT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        name: 'Tech Live 2026',
        venue: 'Grand Arena',
        category: 'Technology',
        dateTime: daysFromNow(10),
        ticketPrice: 50,
        availableSeats: 10,
        ...overrides,
      });
    return res.body.event;
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = testSecret;
    process.env.JWT_EXPIRES_IN = '1h';
    await connectTestDatabase();
  });

  beforeEach(async () => {
    const app = createApp();

    await seedAdmin({
      name: 'Admin User',
      email: 'admin@eventease.local',
      password: 'AdminPassword1',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@eventease.local',
      password: 'AdminPassword1',
    });
    adminToken = adminLogin.body.token;

    const userRegister = await request(app).post('/api/auth/register').send({
      name: 'Alice Buyer',
      email: 'alice@eventease.local',
      password: 'UserPassword1',
    });
    userToken = userRegister.body.token;
    userId = userRegister.body.user.id;

    const otherRegister = await request(app).post('/api/auth/register').send({
      name: 'Bob Buyer',
      email: 'bob@eventease.local',
      password: 'UserPassword1',
    });
    otherUserToken = otherRegister.body.token;
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
    process.env.JWT_SECRET = originalJwtSecret;
  });

  describe('POST /api/events/:id/book', () => {
    it('allows authenticated user to book tickets, decrements seats, snapshots price, and ignores body userId', async () => {
      const app = createApp();
      const event = await createFutureEvent({ ticketPrice: 80, availableSeats: 10 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          tickets: 3,
          userId: new mongoose.Types.ObjectId().toString(),
        });

      expect(res.status).toBe(201);
      expect(res.body.booking).toEqual(
        expect.objectContaining({
          userId,
          eventId: event.id,
          tickets: 3,
          unitPriceSnapshot: 80,
          totalPrice: 240,
          status: 'confirmed',
        }),
      );
      expect(res.body.booking.id).toBeDefined();
      expect(res.body.booking.bookedAt).toBeDefined();
      expect(res.body.booking.createdAt).toBeDefined();
      expect(res.body.booking.updatedAt).toBeDefined();
      expect(res.body.booking._id).toBeUndefined();
      expect(res.body.booking.__v).toBeUndefined();
      expect(res.body.event.availableSeats).toBe(7);

      // Admin updates event price later — existing booking price snapshot must remain unchanged
      await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 150 });

      const persistedBooking = await BookingModel.findById(res.body.booking.id);
      expect(persistedBooking!.unitPriceSnapshot).toBe(80);
      expect(persistedBooking!.totalPrice).toBe(240);
    });

    it('allows admin to book tickets as an authenticated user', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 5 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(201);
      expect(res.body.event.availableSeats).toBe(3);
    });

    it('rejects unauthenticated users with 401', async () => {
      const app = createApp();
      const event = await createFutureEvent();

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .send({ tickets: 1 });

      expect(res.status).toBe(401);
    });

    it('rejects missing, zero, negative, fractional, and non-numeric ticket quantities and leaves inventory unchanged', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 10 });

      for (const badPayload of [
        {},
        { tickets: 0 },
        { tickets: -3 },
        { tickets: 2.5 },
        { tickets: 'two' },
      ]) {
        const res = await request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send(badPayload);

        expect(res.status).toBe(400);
      }

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(10);
    });

    it('rejects quantity greater than available seats with 409 and leaves inventory unchanged', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 3 });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });

      expect(res.status).toBe(409);

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(3);
    });

    it('rejects booking for past events with 400 and leaves inventory unchanged', async () => {
      const app = createApp();
      const pastEvent = await EventModel.create({
        eventCode: 'EVT-PAST-BOOK',
        name: 'Past Event',
        venue: 'Hall',
        category: 'Music',
        dateTime: new Date(Date.now() - 60 * 60 * 1000),
        ticketPrice: 40,
        availableSeats: 20,
      });

      const res = await request(app)
        .post(`/api/events/${pastEvent._id.toString()}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(res.status).toBe(400);

      const freshEvent = await EventModel.findById(pastEvent._id);
      expect(freshEvent!.availableSeats).toBe(20);
    });

    it('prevents overselling when two concurrent booking requests compete for limited seats', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 4 });

      const [resA, resB] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 3 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${otherUserToken}`)
          .send({ tickets: 3 }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(1);

      const totalBookings = await BookingModel.countDocuments({ eventId: event.id });
      expect(totalBookings).toBe(1);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const app = createApp();
      const res = await request(app).get('/api/bookings/me');
      expect(res.status).toBe(401);
    });

    it('returns empty list when user has no bookings', async () => {
      const app = createApp();
      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toEqual([]);
    });

    it('returns only the authenticated user bookings with event details and no internal DB fields', async () => {
      const app = createApp();
      const event1 = await createFutureEvent({ eventCode: 'EVT-ME-1', name: 'First Event' });
      const event2 = await createFutureEvent({ eventCode: 'EVT-ME-2', name: 'Other Event' });

      await request(app)
        .post(`/api/events/${event1.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      await request(app)
        .post(`/api/events/${event2.id}/book`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .send({ tickets: 1 });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].userId).toBe(userId);
      expect(res.body.bookings[0].tickets).toBe(2);
      expect(res.body.bookings[0].event).toEqual(
        expect.objectContaining({
          id: event1.id,
          eventCode: 'EVT-ME-1',
          name: 'First Event',
        }),
      );
      expect(res.body.bookings[0]._id).toBeUndefined();
      expect(res.body.bookings[0].__v).toBeUndefined();
      expect(res.body.bookings[0].event._id).toBeUndefined();
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('allows booking owner to cancel confirmed booking and restores seats once', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });
      const bookingId = bookRes.body.booking.id;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.booking.status).toBe('cancelled');

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(10);

      // Repeat cancel must be rejected with 409 and must not restore seats again
      const repeatRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(repeatRes.status).toBe(409);

      const eventAfterRepeat = await EventModel.findById(event.id);
      expect(eventAfterRepeat!.availableSeats).toBe(10);
    });

    it('rejects unauthenticated requests, non-owners, invalid IDs, and missing bookings', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 10 });
      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });
      const bookingId = bookRes.body.booking.id;

      const unauth = await request(app).post(`/api/bookings/${bookingId}/cancel`);
      expect(unauth.status).toBe(401);

      const otherUser = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${otherUserToken}`);
      expect(otherUser.status).toBe(403);

      const invalidId = await request(app)
        .post('/api/bookings/bad-id/cancel')
        .set('Authorization', `Bearer ${userToken}`);
      expect(invalidId.status).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFound = await request(app)
        .post(`/api/bookings/${missingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(notFound.status).toBe(404);

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(8);
    });

    it('rejects cancellation after event start and leaves booking and inventory unchanged', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });
      const bookingId = bookRes.body.booking.id;

      // Move event dateTime into the past directly in DB to simulate event already started
      await EventModel.findByIdAndUpdate(event.id, {
        dateTime: new Date(Date.now() - 60 * 1000),
      });

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(cancelRes.status).toBe(400);

      const freshBooking = await BookingModel.findById(bookingId);
      expect(freshBooking!.status).toBe('confirmed');

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(7);
    });

    it('restores seats exactly once under concurrent cancellation requests', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 10 });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 5 });
      const bookingId = bookRes.body.booking.id;

      const [res1, res2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${userToken}`),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(10);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('allows admin to add seats and increases availableSeats atomically', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 15 });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 20 });

      expect(res.status).toBe(200);
      expect(res.body.event.availableSeats).toBe(35);
      expect(res.body.event._id).toBeUndefined();
    });

    it('rejects unauthenticated and normal users with 401 and 403', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 15 });

      const unauth = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .send({ seats: 10 });
      expect(unauth.status).toBe(401);

      const forbidden = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 });
      expect(forbidden.status).toBe(403);

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(15);
    });

    it('rejects invalid seat quantities, invalid event IDs, and missing events without altering inventory', async () => {
      const app = createApp();
      const event = await createFutureEvent({ availableSeats: 15 });

      for (const badSeats of [{ seats: 0 }, { seats: -5 }, { seats: 2.5 }, { seats: '10' }]) {
        const res = await request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(badSeats);
        expect(res.status).toBe(400);
      }

      const freshEvent = await EventModel.findById(event.id);
      expect(freshEvent!.availableSeats).toBe(15);

      const badId = await request(app)
        .post('/api/events/not-valid-id/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 5 });
      expect(badId.status).toBe(400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const notFound = await request(app)
        .post(`/api/events/${missingId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 5 });
      expect(notFound.status).toBe(404);
    });
  });
});

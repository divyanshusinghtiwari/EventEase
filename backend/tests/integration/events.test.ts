import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../../src/presentation/app';
import { seedAdmin } from '../../src/infrastructure/database/seedAdmin';
import { EventModel } from '../../src/infrastructure/database/models/EventModel';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('Events Management Integration (Phase 2)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const testSecret = 'events-integration-test-secret-01';

  let adminToken: string;
  let userToken: string;

  const daysFromNow = (days: number): string =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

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
      name: 'Standard User',
      email: 'user@eventease.local',
      password: 'UserPassword1',
    });
    userToken = userRegister.body.token;
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
    process.env.JWT_SECRET = originalJwtSecret;
  });

  describe('POST /api/events', () => {
    it('allows admin to create an event and omits internal database fields', async () => {
      const app = createApp();

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'evt-2026-01',
          name: 'Cloud Native Summit',
          venue: 'Grand Hall A',
          category: 'Technology',
          dateTime: daysFromNow(10),
          ticketPrice: 120,
          availableSeats: 300,
        });

      expect(res.status).toBe(201);
      expect(res.body.event).toEqual(
        expect.objectContaining({
          eventCode: 'EVT-2026-01',
          name: 'Cloud Native Summit',
          venue: 'Grand Hall A',
          category: 'Technology',
          ticketPrice: 120,
          availableSeats: 300,
        }),
      );
      expect(res.body.event.id).toBeDefined();
      expect(res.body.event.createdAt).toBeDefined();
      expect(res.body.event.updatedAt).toBeDefined();
      expect(res.body.event._id).toBeUndefined();
      expect(res.body.event.__v).toBeUndefined();
    });

    it('rejects unauthenticated requests with 401', async () => {
      const app = createApp();

      const res = await request(app).post('/api/events').send({
        eventCode: 'EVT-UNAUTH',
        name: 'Summit',
        venue: 'Hall',
        category: 'Tech',
        dateTime: daysFromNow(5),
        ticketPrice: 50,
        availableSeats: 100,
      });

      expect(res.status).toBe(401);
    });

    it('rejects normal users with 403', async () => {
      const app = createApp();

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'EVT-USER',
          name: 'Summit',
          venue: 'Hall',
          category: 'Tech',
          dateTime: daysFromNow(5),
          ticketPrice: 50,
          availableSeats: 100,
        });

      expect(res.status).toBe(403);
    });

    it('returns 409 for duplicate eventCode', async () => {
      const app = createApp();

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-DUP-1',
          name: 'First Event',
          venue: 'Hall A',
          category: 'Music',
          dateTime: daysFromNow(5),
          ticketPrice: 40,
          availableSeats: 100,
        });

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'evt-dup-1',
          name: 'Second Event',
          venue: 'Hall B',
          category: 'Music',
          dateTime: daysFromNow(6),
          ticketPrice: 60,
          availableSeats: 80,
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error).toBeDefined();
    });

    it('rejects missing fields, past dates, negative prices, and non-integer/negative seats with 400', async () => {
      const app = createApp();

      const missingRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'EVT-MISSING' });
      expect(missingRes.status).toBe(400);

      const pastRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-PAST',
          name: 'Past Show',
          venue: 'Arena',
          category: 'Music',
          dateTime: daysFromNow(-2),
          ticketPrice: 30,
          availableSeats: 50,
        });
      expect(pastRes.status).toBe(400);

      const badPriceRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-PRICE',
          name: 'Negative Price',
          venue: 'Arena',
          category: 'Music',
          dateTime: daysFromNow(3),
          ticketPrice: -15,
          availableSeats: 50,
        });
      expect(badPriceRes.status).toBe(400);

      const badSeatsRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-SEATS',
          name: 'Float Seats',
          venue: 'Arena',
          category: 'Music',
          dateTime: daysFromNow(3),
          ticketPrice: 25,
          availableSeats: 10.5,
        });
      expect(badSeatsRes.status).toBe(400);
    });
  });

  describe('GET /api/events', () => {
    it('returns upcoming events in chronological order, excludes past events, supports pagination, and hides DB internals', async () => {
      const app = createApp();

      await EventModel.create([
        {
          eventCode: 'EVT-PAST-1',
          name: 'Past Concert',
          venue: 'Old Theater',
          category: 'Music',
          dateTime: new Date(Date.now() - 24 * 60 * 60 * 1000),
          ticketPrice: 30,
          availableSeats: 20,
        },
        {
          eventCode: 'EVT-FUT-2',
          name: 'Later Event',
          venue: 'Arena',
          category: 'Sports',
          dateTime: new Date(daysFromNow(15)),
          ticketPrice: 80,
          availableSeats: 100,
        },
        {
          eventCode: 'EVT-FUT-1',
          name: 'Soonest Event',
          venue: 'Club',
          category: 'Music',
          dateTime: new Date(daysFromNow(3)),
          ticketPrice: 45,
          availableSeats: 60,
        },
        {
          eventCode: 'EVT-FUT-3',
          name: 'Future Expo',
          venue: 'Expo Center',
          category: 'Tech',
          dateTime: new Date(daysFromNow(25)),
          ticketPrice: 110,
          availableSeats: 250,
        },
      ]);

      const page1 = await request(app).get('/api/events?page=1&limit=2');

      expect(page1.status).toBe(200);
      expect(page1.body.events).toHaveLength(2);
      expect(page1.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-FUT-1',
        'EVT-FUT-2',
      ]);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(page1.body.events[0]._id).toBeUndefined();
      expect(page1.body.events[0].__v).toBeUndefined();

      const page2 = await request(app).get('/api/events?page=2&limit=2');
      expect(page2.status).toBe(200);
      expect(page2.body.events).toHaveLength(1);
      expect(page2.body.events[0].eventCode).toBe('EVT-FUT-3');
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await EventModel.create([
        {
          eventCode: 'EVT-SEARCH-PAST',
          name: 'Jazz Night Past',
          venue: 'Blue Note',
          category: 'Music',
          dateTime: new Date(Date.now() - 48 * 60 * 60 * 1000),
          ticketPrice: 50,
          availableSeats: 40,
        },
        {
          eventCode: 'EVT-SEARCH-1',
          name: 'Jazz Night Live',
          venue: 'Blue Note Hall',
          category: 'Music',
          dateTime: new Date(daysFromNow(5)),
          ticketPrice: 45,
          availableSeats: 80,
        },
        {
          eventCode: 'EVT-SEARCH-2',
          name: 'Rock Festival',
          venue: 'City Stadium',
          category: 'Music',
          dateTime: new Date(daysFromNow(12)),
          ticketPrice: 150,
          availableSeats: 500,
        },
        {
          eventCode: 'EVT-SEARCH-3',
          name: 'AI & TypeScript Conf',
          venue: 'Blue Note Hall',
          category: 'Technology',
          dateTime: new Date(daysFromNow(20)),
          ticketPrice: 95,
          availableSeats: 200,
        },
      ]);
    });

    it('filters individually by name, venue, category, date range, and price range while excluding past events', async () => {
      const app = createApp();

      const byName = await request(app).get('/api/events/search?name=jazz');
      expect(byName.status).toBe(200);
      expect(byName.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SEARCH-1',
      ]);

      const byVenue = await request(app).get('/api/events/search?venue=blue%20note');
      expect(byVenue.status).toBe(200);
      expect(byVenue.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SEARCH-1',
        'EVT-SEARCH-3',
      ]);

      const byCategory = await request(app).get('/api/events/search?category=music');
      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SEARCH-1',
        'EVT-SEARCH-2',
      ]);

      const byDateRange = await request(app).get(
        `/api/events/search?startDate=${encodeURIComponent(daysFromNow(10))}&endDate=${encodeURIComponent(daysFromNow(15))}`,
      );
      expect(byDateRange.status).toBe(200);
      expect(byDateRange.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SEARCH-2',
      ]);

      const byPriceRange = await request(app).get(
        '/api/events/search?minPrice=40&maxPrice=100',
      );
      expect(byPriceRange.status).toBe(200);
      expect(byPriceRange.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'EVT-SEARCH-1',
        'EVT-SEARCH-3',
      ]);
    });

    it('combines multiple search filters accurately', async () => {
      const app = createApp();

      const combined = await request(app).get(
        `/api/events/search?venue=Blue%20Note&category=Technology&minPrice=80&maxPrice=120&startDate=${encodeURIComponent(daysFromNow(15))}`,
      );

      expect(combined.status).toBe(200);
      expect(combined.body.events).toHaveLength(1);
      expect(combined.body.events[0].eventCode).toBe('EVT-SEARCH-3');
    });

    it('rejects invalid search parameters with 400', async () => {
      const app = createApp();

      const badPrice = await request(app).get('/api/events/search?minPrice=200&maxPrice=50');
      expect(badPrice.status).toBe(400);

      const badDate = await request(app).get('/api/events/search?startDate=not-a-date');
      expect(badDate.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id', () => {
    it('allows admin to update an existing event and prevents duplicate event codes', async () => {
      const app = createApp();

      const first = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-UPD-1',
          name: 'Original Name',
          venue: 'Venue 1',
          category: 'Tech',
          dateTime: daysFromNow(8),
          ticketPrice: 50,
          availableSeats: 100,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-UPD-2',
          name: 'Second Event',
          venue: 'Venue 2',
          category: 'Tech',
          dateTime: daysFromNow(9),
          ticketPrice: 60,
          availableSeats: 100,
        });

      const eventId = first.body.event.id;

      const updateRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Updated Name',
          ticketPrice: 75,
          availableSeats: 120,
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.event.name).toBe('Updated Name');
      expect(updateRes.body.event.ticketPrice).toBe(75);
      expect(updateRes.body.event.availableSeats).toBe(120);
      expect(updateRes.body.event._id).toBeUndefined();

      const dupRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'EVT-UPD-2' });
      expect(dupRes.status).toBe(409);
    });

    it('rejects non-admin, invalid ObjectId, missing event, and invalid update values', async () => {
      const app = createApp();
      const missingId = new mongoose.Types.ObjectId().toString();

      const userRes = await request(app)
        .put(`/api/events/${missingId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Nope' });
      expect(userRes.status).toBe(403);

      const invalidIdRes = await request(app)
        .put('/api/events/not-a-valid-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Nope' });
      expect(invalidIdRes.status).toBe(400);

      const notFoundRes = await request(app)
        .put(`/api/events/${missingId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Missing Event' });
      expect(notFoundRes.status).toBe(404);

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-UPD-VAL',
          name: 'Valid Event',
          venue: 'Hall',
          category: 'Tech',
          dateTime: daysFromNow(8),
          ticketPrice: 40,
          availableSeats: 50,
        });

      const pastDateUpdate = await request(app)
        .put(`/api/events/${created.body.event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ dateTime: daysFromNow(-1) });
      expect(pastDateUpdate.status).toBe(400);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('allows admin to delete an event and handles missing/invalid IDs and non-admin callers', async () => {
      const app = createApp();

      const created = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-DEL-1',
          name: 'Delete Me',
          venue: 'Hall',
          category: 'Tech',
          dateTime: daysFromNow(10),
          ticketPrice: 25,
          availableSeats: 40,
        });
      const eventId = created.body.event.id;

      const userDel = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(userDel.status).toBe(403);

      const badIdDel = await request(app)
        .delete('/api/events/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(badIdDel.status).toBe(400);

      const adminDel = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminDel.status).toBe(200);

      const repeatDel = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(repeatDel.status).toBe(404);
    });
  });
});

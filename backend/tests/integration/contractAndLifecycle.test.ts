import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../../src/presentation/app';
import { seedAdmin } from '../../src/infrastructure/database/seedAdmin';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('API Contract & Full-Stack Lifecycle Integration (Phase 5)', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const testSecret = 'phase5-contract-integration-secret';

  const daysFromNow = (days: number): string =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  beforeAll(async () => {
    process.env.JWT_SECRET = testSecret;
    process.env.JWT_EXPIRES_IN = '1h';
    await connectTestDatabase();
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
    process.env.JWT_SECRET = originalJwtSecret;
  });

  it('returns consistent JSON error envelopes across 400, 401, 403, 404 (including unmatched /api routes), and 409', async () => {
    const app = createApp();

    await seedAdmin({
      name: 'Contract Admin',
      email: 'admin@contract.local',
      password: 'AdminPassword1',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@contract.local',
      password: 'AdminPassword1',
    });
    const adminToken = adminLogin.body.token as string;

    const userReg = await request(app).post('/api/auth/register').send({
      name: 'Contract User',
      email: 'user@contract.local',
      password: 'UserPassword1',
      role: 'admin',
    });
    expect(userReg.status).toBe(201);
    expect(userReg.body.user.role).toBe('user');
    const userToken = userReg.body.token as string;

    // 400 Bad Request
    const badReq = await request(app).post('/api/auth/login').send({ email: '' });
    expect(badReq.status).toBe(400);
    expect(badReq.body).toEqual({
      error: {
        code: expect.any(String),
        message: expect.any(String),
      },
    });

    // 401 Unauthorized
    const unauth = await request(app).get('/api/bookings/me');
    expect(unauth.status).toBe(401);
    expect(unauth.body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: expect.any(String),
      },
    });

    // 403 Forbidden
    const forbidden = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'EVT-FORBIDDEN',
        name: 'Blocked',
        venue: 'Hall',
        category: 'Tech',
        dateTime: daysFromNow(5),
        ticketPrice: 10,
        availableSeats: 10,
      });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: expect.any(String),
      },
    });

    // 404 Not Found on missing resource
    const missingEventId = new mongoose.Types.ObjectId().toString();
    const notFoundResource = await request(app)
      .delete(`/api/events/${missingEventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notFoundResource.status).toBe(404);
    expect(notFoundResource.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });

    // 404 Not Found on unmatched /api route must also return JSON error envelope
    const notFoundRoute = await request(app).get('/api/nonexistent-endpoint');
    expect(notFoundRoute.status).toBe(404);
    expect(notFoundRoute.headers['content-type']).toMatch(/application\/json/i);
    expect(notFoundRoute.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });

    // 409 Conflict
    const dupReg = await request(app).post('/api/auth/register').send({
      name: 'Dup User',
      email: 'user@contract.local',
      password: 'UserPassword1',
    });
    expect(dupReg.status).toBe(409);
    expect(dupReg.body).toEqual({
      error: {
        code: 'CONFLICT',
        message: expect.any(String),
      },
    });
  });

  it('executes full end-to-end EventEase lifecycle while preserving DTO contracts and inventory invariants', async () => {
    const app = createApp();

    await seedAdmin({
      name: 'Lifecycle Admin',
      email: 'admin@lifecycle.local',
      password: 'AdminPassword1',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@lifecycle.local',
      password: 'AdminPassword1',
    });
    const adminToken = adminLogin.body.token as string;

    const aliceReg = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@lifecycle.local',
      password: 'UserPassword1',
    });
    const aliceToken = aliceReg.body.token as string;

    const bobReg = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@lifecycle.local',
      password: 'UserPassword1',
    });
    const bobToken = bobReg.body.token as string;

    // 1. Admin creates event
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-E2E-1',
        name: 'FullStack Conf',
        venue: 'Expo Hall',
        category: 'Technology',
        dateTime: daysFromNow(12),
        ticketPrice: 100,
        availableSeats: 5,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id as string;
    expect(Object.keys(createRes.body.event).sort()).toEqual([
      'availableSeats',
      'category',
      'createdAt',
      'dateTime',
      'eventCode',
      'id',
      'name',
      'ticketPrice',
      'updatedAt',
      'venue',
    ]);

    // 2. Public list & search match contract
    const listRes = await request(app).get('/api/events?page=1&limit=10');
    expect(listRes.status).toBe(200);
    expect(listRes.body.events).toHaveLength(1);
    expect(listRes.body.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const searchRes = await request(app).get(
      '/api/events/search?name=FullStack&venue=Expo&category=Technology&minPrice=50&maxPrice=150',
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events).toHaveLength(1);

    // 3. Concurrent bookings cannot oversell 5 seats (4 + 4 -> one 201, one 409)
    const [bookAlice, bookBob] = await Promise.all([
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({ tickets: 4 }),
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${bobToken}`)
        .send({ tickets: 4 }),
    ]);

    const winner = bookAlice.status === 201 ? bookAlice : bookBob;
    const loser = bookAlice.status === 201 ? bookBob : bookAlice;
    const winnerToken = bookAlice.status === 201 ? aliceToken : bobToken;
    const loserToken = bookAlice.status === 201 ? bobToken : aliceToken;

    expect(winner.status).toBe(201);
    expect(loser.status).toBe(409);
    expect(winner.body.event.availableSeats).toBe(1);
    expect(winner.body.booking.unitPriceSnapshot).toBe(100);
    expect(winner.body.booking.totalPrice).toBe(400);

    // 4. Admin updates ticket price; winner's booking snapshot remains unchanged
    const updateRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 175 });
    expect(updateRes.status).toBe(200);

    const winnerBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(winnerBookings.status).toBe(200);
    expect(winnerBookings.body.bookings).toHaveLength(1);
    expect(winnerBookings.body.bookings[0].unitPriceSnapshot).toBe(100);
    expect(winnerBookings.body.bookings[0].totalPrice).toBe(400);

    const loserBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${loserToken}`);
    expect(loserBookings.status).toBe(200);
    expect(loserBookings.body.bookings).toEqual([]);

    // 5. Non-owner cannot cancel; owner concurrent cancel restores seats exactly once
    const bookingId = winner.body.booking.id as string;
    const nonOwnerCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${loserToken}`);
    expect(nonOwnerCancel.status).toBe(403);

    const [cancel1, cancel2] = await Promise.all([
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${winnerToken}`),
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${winnerToken}`),
    ]);
    expect([cancel1.status, cancel2.status].sort((a, b) => a - b)).toEqual([200, 409]);

    // 6. Admin adds seats & deletes event
    const addSeatsRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(addSeatsRes.status).toBe(200);
    expect(addSeatsRes.body.event.availableSeats).toBe(15);

    const deleteRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);
  });
});

import request from 'supertest';
import { createApp } from '../../src/presentation/app';
import { UserModel } from '../../src/infrastructure/database/models/UserModel';
import { seedAdmin } from '../../src/infrastructure/database/seedAdmin';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('Phase 7 Security Headers, Rate Limiting & Mongoose 9 Integration', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalJwtExpiresIn = process.env.JWT_EXPIRES_IN;
  const testSecret = 'phase7-security-integration-secret-key';

  const futureIso = (days = 10): string =>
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
    process.env.JWT_EXPIRES_IN = originalJwtExpiresIn;
  });

  describe('HTTP security headers with Helmet (Task 4)', () => {
    it('sets Helmet security headers on API responses, hides x-powered-by, and preserves CORS without strict CSP breakage', async () => {
      const app = createApp();

      const healthRes = await request(app)
        .get('/api/health')
        .set('Origin', 'http://localhost:5173');

      expect(healthRes.status).toBe(200);
      expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
      expect(healthRes.headers['x-frame-options']).toBeDefined();
      expect(healthRes.headers['referrer-policy']).toBeDefined();
      expect(healthRes.headers['x-powered-by']).toBeUndefined();
      expect(healthRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(healthRes.headers['content-security-policy']).toBeUndefined();

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Origin', 'http://localhost:5173');

      expect(eventsRes.status).toBe(200);
      expect(eventsRes.headers['x-content-type-options']).toBe('nosniff');
      expect(eventsRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    });
  });

  describe('Authentication rate limiting (Task 3)', () => {
    it('allows normal login and register requests, rejects excessive login attempts with JSON 429, and keeps unrelated endpoints accessible', async () => {
      const app = createApp();

      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Rate Limit User',
        email: 'ratelimit@example.com',
        password: 'Password1',
      });
      expect(registerRes.status).toBe(201);

      const loginOkRes = await request(app).post('/api/auth/login').send({
        email: 'ratelimit@example.com',
        password: 'Password1',
      });
      expect(loginOkRes.status).toBe(200);

      // Exceed login rate limit (20 requests per window; 21st request must trigger 429)
      let rateLimitedResponse: request.Response | undefined;
      for (let i = 0; i < 25; i += 1) {
        const attempt = await request(app).post('/api/auth/login').send({
          email: `unknown-${i}@example.com`,
          password: 'WrongPassword1',
        });
        if (attempt.status === 429) {
          rateLimitedResponse = attempt;
          break;
        }
      }

      expect(rateLimitedResponse).toBeDefined();
      expect(rateLimitedResponse?.status).toBe(429);
      expect(rateLimitedResponse?.body).toEqual({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: expect.any(String),
        },
      });

      // Unrelated browsing & health endpoints must not be blocked by auth limiter
      const healthRes = await request(app).get('/api/health');
      expect(healthRes.status).toBe(200);

      const eventsRes = await request(app).get('/api/events');
      expect(eventsRes.status).toBe(200);
    });

    it('rejects excessive registration attempts with JSON 429', async () => {
      const app = createApp();

      let rateLimitedResponse: request.Response | undefined;
      for (let i = 0; i < 25; i += 1) {
        const attempt = await request(app).post('/api/auth/register').send({
          name: 'Invalid',
          email: 'not-an-email',
          password: 'short',
        });
        if (attempt.status === 429) {
          rateLimitedResponse = attempt;
          break;
        }
      }

      expect(rateLimitedResponse).toBeDefined();
      expect(rateLimitedResponse?.status).toBe(429);
      expect(rateLimitedResponse?.body).toEqual({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: expect.any(String),
        },
      });
    });
  });

  describe('Mongoose 9 query, booking rounding & duplicate index compatibility (Tasks 1 & 7)', () => {
    it('supports event creation, decimal booking rounding, QueryFilter search, and unique conflict handling on Mongoose 9', async () => {
      const app = createApp();

      await seedAdmin({
        name: 'Admin User',
        email: 'admin-p7@example.com',
        password: 'AdminPassword1',
      });
      const adminDoc = await UserModel.findOne({ email: 'admin-p7@example.com' });
      expect(adminDoc?.role).toBe('admin');

      const adminLogin = await request(app).post('/api/auth/login').send({
        email: 'admin-p7@example.com',
        password: 'AdminPassword1',
      });
      const adminToken = adminLogin.body.token as string;

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'M9-ROUND-01',
          name: 'Mongoose Nine Showcase',
          venue: 'Main Pavilion',
          category: 'Technology',
          dateTime: futureIso(12),
          ticketPrice: 19.99,
          availableSeats: 10,
        });
      expect(createRes.status).toBe(201);
      const eventId = createRes.body.event.id as string;

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'm9-round-01',
          name: 'Duplicate Code',
          venue: 'Main Pavilion',
          category: 'Technology',
          dateTime: futureIso(12),
          ticketPrice: 19.99,
          availableSeats: 5,
        });
      expect(dupRes.status).toBe(409);

      const searchRes = await request(app)
        .get('/api/events/search')
        .query({ name: 'Mongoose', category: 'Technology' });
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.events).toHaveLength(1);

      const userReg = await request(app).post('/api/auth/register').send({
        name: 'Buyer One',
        email: 'buyer1@example.com',
        password: 'Password1',
      });
      const userToken = userReg.body.token as string;

      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });

      expect(bookRes.status).toBe(201);
      expect(bookRes.body.booking.unitPriceSnapshot).toBe(19.99);
      expect(bookRes.body.booking.totalPrice).toBe(59.97);
    });
  });
});

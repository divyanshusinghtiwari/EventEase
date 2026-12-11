import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/presentation/app';
import { UserModel } from '../../src/infrastructure/database/models/UserModel';
import { seedAdmin } from '../../src/infrastructure/database/seedAdmin';
import { createAuthMiddleware } from '../../src/presentation/middlewares/authMiddleware';
import { requireRole } from '../../src/presentation/middlewares/roleMiddleware';
import { errorMiddleware } from '../../src/presentation/middlewares/errorMiddleware';
import { JwtTokenService } from '../../src/infrastructure/security/JwtTokenService';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('Authentication & Authorization Integration', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const testSecret = 'integration-test-jwt-secret-key-01';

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

  describe('POST /api/auth/register', () => {
    it('registers a new user with bcrypt-hashed password and never returns passwordHash', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'Jane@Example.com',
        password: 'Password1',
      });

      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toEqual(
        expect.objectContaining({
          name: 'Jane Doe',
          email: 'jane@example.com',
          role: 'user',
        }),
      );
      expect(res.body.user.id).toBeDefined();
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.user.passwordHash).toBeUndefined();

      const storedUser = await UserModel.findOne({ email: 'jane@example.com' });
      expect(storedUser).not.toBeNull();
      expect(storedUser!.passwordHash).not.toBe('Password1');
      expect(storedUser!.passwordHash.startsWith('$2')).toBe(true);
      expect(storedUser!.role).toBe('user');
    });

    it('never allows public registration to create an admin user', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send({
        name: 'Sneaky User',
        email: 'sneaky@example.com',
        password: 'Password1',
        role: 'admin',
      });

      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('user');

      const storedUser = await UserModel.findOne({ email: 'sneaky@example.com' });
      expect(storedUser!.role).toBe('user');
    });

    it('rejects duplicate email addresses (case-insensitive) with 409', async () => {
      const app = createApp();

      await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'Password1',
      });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Jane Two',
        email: 'JANE@example.com',
        password: 'Password1',
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeDefined();
    });

    it('rejects invalid email addresses with 400', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'not-an-email',
        password: 'Password1',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it('rejects missing required fields with 400', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/register').send({
        email: 'jane@example.com',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it.each(['short1A', 'lowercase1', 'UPPERCASE1', 'NoNumbersHere'])(
      'rejects weak password "%s" with 400',
      async (weakPassword) => {
        const app = createApp();

        const res = await request(app).post('/api/auth/register').send({
          name: 'Jane Doe',
          email: 'jane@example.com',
          password: weakPassword,
        });

        expect(res.status).toBe(400);
        expect(res.body.error).toBeDefined();
      },
    );
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      const app = createApp();
      await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'Password1',
      });
    });

    it('authenticates valid credentials and returns a valid JWT without passwordHash', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/login').send({
        email: 'jane@example.com',
        password: 'Password1',
      });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user.email).toBe('jane@example.com');
      expect(res.body.user.passwordHash).toBeUndefined();

      const decoded = jwt.verify(res.body.token, testSecret) as {
        userId: string;
        role: string;
      };
      expect(decoded.userId).toBe(res.body.user.id);
      expect(decoded.role).toBe('user');
    });

    it('rejects incorrect passwords with 401', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/login').send({
        email: 'jane@example.com',
        password: 'WrongPassword1',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects unknown email addresses with 401', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password1',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it('rejects missing credentials with 400', async () => {
      const app = createApp();

      const res = await request(app).post('/api/auth/login').send({
        email: 'jane@example.com',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });

  describe('Auth Middleware, Role Authorization & Controlled Admin Seed', () => {
    function buildProtectedTestApp() {
      const testApp = express();
      testApp.use(express.json());

      const tokenService = new JwtTokenService(testSecret, '1h');
      const authenticate = createAuthMiddleware(tokenService);

      testApp.get('/protected', authenticate, (req, res) => {
        res.status(200).json({ user: req.user });
      });

      testApp.get('/admin-only', authenticate, requireRole('admin'), (req, res) => {
        res.status(200).json({ message: 'Admin access granted', user: req.user });
      });

      testApp.use(errorMiddleware);
      return testApp;
    }

    it('rejects missing tokens with 401', async () => {
      const testApp = buildProtectedTestApp();

      const res = await request(testApp).get('/protected');

      expect(res.status).toBe(401);
    });

    it('rejects malformed tokens with 401', async () => {
      const testApp = buildProtectedTestApp();

      const res = await request(testApp)
        .get('/protected')
        .set('Authorization', 'Bearer malformed.jwt.token');

      expect(res.status).toBe(401);
    });

    it('rejects expired tokens with 401', async () => {
      const testApp = buildProtectedTestApp();
      const expiredToken = jwt.sign(
        { userId: 'user-1', role: 'user' },
        testSecret,
        { expiresIn: -10 },
      );

      const res = await request(testApp)
        .get('/protected')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
    });

    it('allows normal user on /protected but rejects on /admin-only with 403', async () => {
      const mainApp = createApp();
      const registerRes = await request(mainApp).post('/api/auth/register').send({
        name: 'Normal User',
        email: 'normal@example.com',
        password: 'Password1',
      });
      const userToken = registerRes.body.token;

      const testApp = buildProtectedTestApp();

      const protectedRes = await request(testApp)
        .get('/protected')
        .set('Authorization', `Bearer ${userToken}`);
      expect(protectedRes.status).toBe(200);
      expect(protectedRes.body.user.role).toBe('user');

      const adminRes = await request(testApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${userToken}`);
      expect(adminRes.status).toBe(403);
    });

    it('provisions an admin via controlled seedAdmin and allows access to /admin-only', async () => {
      await seedAdmin({
        name: 'Platform Admin',
        email: 'admin@eventease.local',
        password: 'AdminPassword1',
      });

      const mainApp = createApp();
      const loginRes = await request(mainApp).post('/api/auth/login').send({
        email: 'admin@eventease.local',
        password: 'AdminPassword1',
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.role).toBe('admin');

      const testApp = buildProtectedTestApp();
      const adminRes = await request(testApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${loginRes.body.token}`);

      expect(adminRes.status).toBe(200);
      expect(adminRes.body.user.role).toBe('admin');
    });
  });
});

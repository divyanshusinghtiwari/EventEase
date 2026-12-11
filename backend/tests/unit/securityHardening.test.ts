import jwt from 'jsonwebtoken';
import { BookingService } from '../../src/application/services/BookingService';
import { IBookingRepository } from '../../src/domain/repositories/IBookingRepository';
import { IEventInventoryRepository } from '../../src/domain/repositories/IEventInventoryRepository';
import { Event } from '../../src/domain/entities/Event';
import { UnauthorizedError } from '../../src/domain/errors/AppErrors';
import { getJwtSecret, loadRuntimeEnv } from '../../src/infrastructure/config/env';
import { JwtTokenService } from '../../src/infrastructure/security/JwtTokenService';

describe('Phase 7 Security & Reliability Unit Hardening', () => {
  describe('JWT secret environment validation (Task 5)', () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    it('rejects a missing JWT_SECRET', () => {
      delete process.env.JWT_SECRET;
      expect(() => getJwtSecret()).toThrow();
    });

    it('rejects an empty or whitespace-only JWT_SECRET', () => {
      process.env.JWT_SECRET = '   \t\n  ';
      expect(() => getJwtSecret()).toThrow();
    });

    it('rejects the .env.example placeholder secret without logging it', () => {
      const placeholder = 'replace-with-a-strong-random-secret';
      process.env.JWT_SECRET = placeholder;
      let caughtError: Error | undefined;

      try {
        getJwtSecret();
      } catch (err) {
        caughtError = err as Error;
      }

      expect(caughtError).toBeDefined();
      expect(caughtError?.message).not.toContain(placeholder);
    });

    it('rejects secrets shorter than 32 characters without echoing the secret', () => {
      const weakSecret = 'short-secret-under-32-chars';
      process.env.JWT_SECRET = weakSecret;
      let caughtError: Error | undefined;

      try {
        getJwtSecret();
      } catch (err) {
        caughtError = err as Error;
      }

      expect(caughtError).toBeDefined();
      expect(caughtError?.message).not.toContain(weakSecret);
    });

    it('accepts a strong random secret of at least 32 characters in loadRuntimeEnv', () => {
      const strongSecret = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
      process.env.MONGO_URI = 'mongodb://localhost:27017/eventease_test';
      process.env.JWT_SECRET = strongSecret;

      expect(getJwtSecret()).toBe(strongSecret);
      expect(loadRuntimeEnv().jwtSecret).toBe(strongSecret);
    });
  });

  describe('JwtTokenService HS256 algorithm pinning (Task 6)', () => {
    const strongSecret = 'unit-test-strong-hs256-secret-32ch';

    it('signs tokens explicitly with the HS256 algorithm', () => {
      const tokenService = new JwtTokenService(strongSecret, '1h');
      const token = tokenService.sign({ userId: 'user-1', role: 'user' });
      const decoded = jwt.decode(token, { complete: true });

      expect(decoded?.header.alg).toBe('HS256');
      expect(tokenService.verify(token)).toEqual({
        userId: 'user-1',
        role: 'user',
      });
    });

    it('rejects tokens signed with HS384 or HS512 even when signed with the same secret', () => {
      const tokenService = new JwtTokenService(strongSecret, '1h');
      const hs384Token = jwt.sign({ userId: 'user-1', role: 'admin' }, strongSecret, {
        algorithm: 'HS384',
        expiresIn: '1h',
      });
      const hs512Token = jwt.sign({ userId: 'user-1', role: 'admin' }, strongSecret, {
        algorithm: 'HS512',
        expiresIn: '1h',
      });

      expect(() => tokenService.verify(hs384Token)).toThrow(UnauthorizedError);
      expect(() => tokenService.verify(hs512Token)).toThrow(UnauthorizedError);
    });

    it('rejects unsigned alg=none tokens, invalid signatures, and expired tokens', async () => {
      const tokenService = new JwtTokenService(strongSecret, '1h');
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ userId: 'user-1', role: 'admin' })).toString(
        'base64url',
      );
      const unsignedToken = `${header}.${payload}.`;

      expect(() => tokenService.verify(unsignedToken)).toThrow(UnauthorizedError);

      const wrongSigToken = jwt.sign({ userId: 'user-1', role: 'user' }, 'wrong-secret-01234567890123456789', {
        algorithm: 'HS256',
      });
      expect(() => tokenService.verify(wrongSigToken)).toThrow(UnauthorizedError);

      const expiringService = new JwtTokenService(strongSecret, '1ms');
      const expiredToken = expiringService.sign({ userId: 'user-1', role: 'user' });
      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(() => expiringService.verify(expiredToken)).toThrow(UnauthorizedError);
    });
  });

  describe('BookingService decimal price precision (Task 7)', () => {
    it('rounds totalPrice to 2 decimal places while preserving exact unitPriceSnapshot', async () => {
      const bookingRepo: jest.Mocked<IBookingRepository> = {
        create: jest.fn().mockImplementation(async (input) => ({
          id: '507f1f77bcf86cd799439099',
          ...input,
          status: 'confirmed',
          createdAt: new Date(),
          updatedAt: new Date(),
        })),
        findById: jest.fn(),
        findByUserIdWithEvents: jest.fn(),
        cancelConfirmedById: jest.fn(),
      };

      const decimalEvent: Event = {
        id: '507f1f77bcf86cd799439011',
        eventCode: 'DEC-1999',
        name: 'Decimal Price Concert',
        venue: 'Hall A',
        category: 'Music',
        dateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ticketPrice: 19.99,
        availableSeats: 25,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const inventoryRepo: jest.Mocked<IEventInventoryRepository> = {
        findEventById: jest.fn().mockResolvedValue(decimalEvent),
        reserveSeats: jest.fn().mockResolvedValue({ ...decimalEvent, availableSeats: 22 }),
        restoreSeats: jest.fn(),
        addSeats: jest.fn(),
      };

      const bookingService = new BookingService(bookingRepo, inventoryRepo);
      const result = await bookingService.bookTickets(
        '507f1f77bcf86cd799439033',
        decimalEvent.id,
        { tickets: 3 },
      );

      expect(result.booking.unitPriceSnapshot).toBe(19.99);
      expect(result.booking.totalPrice).toBe(59.97);
      expect(bookingRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          unitPriceSnapshot: 19.99,
          totalPrice: 59.97,
        }),
      );

      // IEEE-754 floating point gives 19.99 * 7 === 139.92999999999998 without rounding
      const secondResult = await bookingService.bookTickets(
        '507f1f77bcf86cd799439033',
        decimalEvent.id,
        { tickets: 7 },
      );

      expect(secondResult.booking.unitPriceSnapshot).toBe(19.99);
      expect(secondResult.booking.totalPrice).toBe(139.93);
      expect(bookingRepo.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          unitPriceSnapshot: 19.99,
          totalPrice: 139.93,
        }),
      );
    });
  });
});

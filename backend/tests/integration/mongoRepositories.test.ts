import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/presentation/app';
import { MongoEventRepository } from '../../src/infrastructure/database/MongoEventRepository';
import { MongoEventInventoryRepository } from '../../src/infrastructure/database/MongoEventInventoryRepository';
import { MongoBookingRepository } from '../../src/infrastructure/database/MongoBookingRepository';
import { EventModel } from '../../src/infrastructure/database/models/EventModel';
import {
  connectTestDatabase,
  clearTestDatabase,
  disconnectTestDatabase,
} from '../helpers/mongoTestHelper';

describe('Phase 8 Repository Queries, Deprecation Check & Date Boundary Integration', () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const testSecret = 'phase8-repository-date-boundary-secret';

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

  it('executes findOneAndUpdate queries across repositories without Mongoose new-option deprecation warnings and preserves return values and nulls', async () => {
    const mongooseWarnings: string[] = [];
    const onWarning = (warning: Error) => {
      if (warning.message.includes('findOneAndUpdate')) {
        mongooseWarnings.push(warning.message);
      }
    };
    process.on('warning', onWarning);

    try {
      const eventRepo = new MongoEventRepository();
      const inventoryRepo = new MongoEventInventoryRepository();
      const bookingRepo = new MongoBookingRepository();

      const futureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const createdEvent = await eventRepo.create({
        eventCode: 'P8-REPO-01',
        name: 'Repository Test Event',
        venue: 'Test Hall',
        category: 'Tech',
        dateTime: futureDate,
        ticketPrice: 50,
        availableSeats: 10,
      });

      const updatedEvent = await eventRepo.updateById(createdEvent.id, {
        name: 'Updated Repository Event',
        ticketPrice: 65,
      });
      expect(updatedEvent?.name).toBe('Updated Repository Event');
      expect(updatedEvent?.ticketPrice).toBe(65);

      const missingUpdate = await eventRepo.updateById(
        new mongoose.Types.ObjectId().toString(),
        { name: 'Missing' },
      );
      expect(missingUpdate).toBeNull();

      const reserved = await inventoryRepo.reserveSeats(
        createdEvent.id,
        4,
        new Date(),
      );
      expect(reserved?.availableSeats).toBe(6);

      const overReserved = await inventoryRepo.reserveSeats(
        createdEvent.id,
        10,
        new Date(),
      );
      expect(overReserved).toBeNull();

      const added = await inventoryRepo.addSeats(createdEvent.id, 3);
      expect(added?.availableSeats).toBe(9);

      const missingAdd = await inventoryRepo.addSeats(
        new mongoose.Types.ObjectId().toString(),
        3,
      );
      expect(missingAdd).toBeNull();

      const restored = await inventoryRepo.restoreSeats(createdEvent.id, 4);
      expect(restored?.availableSeats).toBe(13);

      const userId = new mongoose.Types.ObjectId().toString();
      const otherUserId = new mongoose.Types.ObjectId().toString();
      const booking = await bookingRepo.create({
        userId,
        eventId: createdEvent.id,
        tickets: 2,
        unitPriceSnapshot: 65,
        totalPrice: 130,
        bookedAt: new Date(),
        status: 'confirmed',
      });

      const unauthorizedCancel = await bookingRepo.cancelConfirmedById(
        booking.id,
        otherUserId,
      );
      expect(unauthorizedCancel).toBeNull();

      const cancelled = await bookingRepo.cancelConfirmedById(booking.id, userId);
      expect(cancelled?.status).toBe('cancelled');

      const duplicateCancel = await bookingRepo.cancelConfirmedById(
        booking.id,
        userId,
      );
      expect(duplicateCancel).toBeNull();

      await new Promise((resolve) => setImmediate(resolve));
      expect(mongooseWarnings).toEqual([]);
    } finally {
      process.off('warning', onWarning);
    }
  });

  it('includes events late on the selected UTC endDate and excludes adjacent before/after days', async () => {
    const app = createApp();

    const formatUtcDate = (daysAhead: number): string => {
      const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
      return d.toISOString().slice(0, 10);
    };

    const startDay = formatUtcDate(10);
    const endDay = formatUtcDate(12);
    const dayBeforeStart = formatUtcDate(9);
    const dayAfterEnd = formatUtcDate(13);

    await EventModel.create([
      {
        eventCode: 'BOUNDARY-BEFORE',
        name: 'Late Day Before Start',
        venue: 'Hall 1',
        category: 'Music',
        dateTime: new Date(`${dayBeforeStart}T23:59:59.999Z`),
        ticketPrice: 40,
        availableSeats: 50,
      },
      {
        eventCode: 'BOUNDARY-START-AM',
        name: 'Midnight Start Day',
        venue: 'Hall 1',
        category: 'Music',
        dateTime: new Date(`${startDay}T00:00:00.000Z`),
        ticketPrice: 40,
        availableSeats: 50,
      },
      {
        eventCode: 'BOUNDARY-END-LATE',
        name: 'Late Night On End Day',
        venue: 'Hall 1',
        category: 'Music',
        dateTime: new Date(`${endDay}T22:45:00.000Z`),
        ticketPrice: 40,
        availableSeats: 50,
      },
      {
        eventCode: 'BOUNDARY-END-LAST-MS',
        name: 'Last Second On End Day',
        venue: 'Hall 1',
        category: 'Music',
        dateTime: new Date(`${endDay}T23:59:59.999Z`),
        ticketPrice: 40,
        availableSeats: 50,
      },
      {
        eventCode: 'BOUNDARY-AFTER',
        name: 'Midnight Day After End',
        venue: 'Hall 1',
        category: 'Music',
        dateTime: new Date(`${dayAfterEnd}T00:00:00.000Z`),
        ticketPrice: 40,
        availableSeats: 50,
      },
    ]);

    const rangeRes = await request(app)
      .get('/api/events/search')
      .query({ startDate: startDay, endDate: endDay });

    expect(rangeRes.status).toBe(200);
    expect(rangeRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'BOUNDARY-START-AM',
      'BOUNDARY-END-LATE',
      'BOUNDARY-END-LAST-MS',
    ]);

    const singleDayRes = await request(app)
      .get('/api/events/search')
      .query({ startDate: endDay, endDate: endDay });

    expect(singleDayRes.status).toBe(200);
    expect(
      singleDayRes.body.events.map((e: { eventCode: string }) => e.eventCode),
    ).toEqual(['BOUNDARY-END-LATE', 'BOUNDARY-END-LAST-MS']);
  });
});

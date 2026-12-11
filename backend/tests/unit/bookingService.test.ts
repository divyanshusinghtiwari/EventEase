import { BookingService } from '../../src/application/services/BookingService';
import { IBookingRepository } from '../../src/domain/repositories/IBookingRepository';
import { IEventInventoryRepository } from '../../src/domain/repositories/IEventInventoryRepository';
import { Event } from '../../src/domain/entities/Event';
import { Booking, BookingWithEvent } from '../../src/domain/entities/Booking';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors/AppErrors';

describe('BookingService', () => {
  let bookingRepo: jest.Mocked<IBookingRepository>;
  let inventoryRepo: jest.Mocked<IEventInventoryRepository>;
  let bookingService: BookingService;

  const eventId = '507f1f77bcf86cd799439011';
  const bookingId = '507f1f77bcf86cd799439022';
  const ownerId = '507f1f77bcf86cd799439033';
  const otherUserId = '507f1f77bcf86cd799439044';

  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 60 * 60 * 1000);

  const sampleEvent: Event = {
    id: eventId,
    eventCode: 'EVT-301',
    name: 'AI Summit',
    venue: 'Main Arena',
    category: 'Technology',
    dateTime: futureDate,
    ticketPrice: 75,
    availableSeats: 50,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  const sampleBooking: Booking = {
    id: bookingId,
    userId: ownerId,
    eventId,
    tickets: 3,
    unitPriceSnapshot: 75,
    totalPrice: 225,
    bookedAt: new Date('2026-02-01T10:00:00.000Z'),
    status: 'confirmed',
    createdAt: new Date('2026-02-01T10:00:00.000Z'),
    updatedAt: new Date('2026-02-01T10:00:00.000Z'),
  };

  beforeEach(() => {
    bookingRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findByUserIdWithEvents: jest.fn(),
      cancelConfirmedById: jest.fn(),
    };
    inventoryRepo = {
      findEventById: jest.fn(),
      reserveSeats: jest.fn(),
      restoreSeats: jest.fn(),
      addSeats: jest.fn(),
    };
    bookingService = new BookingService(bookingRepo, inventoryRepo);
  });

  describe('bookTickets', () => {
    it('atomically reserves seats, snapshots unitPrice and totalPrice, and creates confirmed booking', async () => {
      inventoryRepo.findEventById.mockResolvedValue(sampleEvent);
      inventoryRepo.reserveSeats.mockResolvedValue({
        ...sampleEvent,
        availableSeats: 47,
      });
      bookingRepo.create.mockResolvedValue(sampleBooking);

      const result = await bookingService.bookTickets(ownerId, eventId, {
        tickets: 3,
      });

      expect(inventoryRepo.reserveSeats).toHaveBeenCalledWith(
        eventId,
        3,
        expect.any(Date),
      );
      expect(bookingRepo.create).toHaveBeenCalledWith({
        userId: ownerId,
        eventId,
        tickets: 3,
        unitPriceSnapshot: 75,
        totalPrice: 225,
        bookedAt: expect.any(Date),
        status: 'confirmed',
      });
      expect(result.booking.totalPrice).toBe(225);
      expect(result.booking.unitPriceSnapshot).toBe(75);
      expect(result.event.availableSeats).toBe(47);
    });

    it('rejects invalid eventId or invalid ticket count with ValidationError', async () => {
      await expect(
        bookingService.bookTickets(ownerId, 'bad-id', { tickets: 2 }),
      ).rejects.toThrow(ValidationError);

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 0 }),
      ).rejects.toThrow(ValidationError);

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 1.5 }),
      ).rejects.toThrow(ValidationError);
    });

    it('throws NotFoundError when event does not exist', async () => {
      inventoryRepo.findEventById.mockResolvedValue(null);

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 2 }),
      ).rejects.toThrow(NotFoundError);
    });

    it('rejects booking for past events with ValidationError', async () => {
      inventoryRepo.findEventById.mockResolvedValue({
        ...sampleEvent,
        dateTime: pastDate,
      });

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 2 }),
      ).rejects.toThrow(ValidationError);

      expect(inventoryRepo.reserveSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError when atomic seat reservation fails due to insufficient inventory', async () => {
      inventoryRepo.findEventById.mockResolvedValue({
        ...sampleEvent,
        availableSeats: 2,
      });
      inventoryRepo.reserveSeats.mockResolvedValue(null);

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 5 }),
      ).rejects.toThrow(ConflictError);

      expect(bookingRepo.create).not.toHaveBeenCalled();
    });

    it('restores reserved seats if booking persistence throws unexpectedly', async () => {
      inventoryRepo.findEventById.mockResolvedValue(sampleEvent);
      inventoryRepo.reserveSeats.mockResolvedValue({
        ...sampleEvent,
        availableSeats: 47,
      });
      bookingRepo.create.mockRejectedValue(new Error('DB write error'));
      inventoryRepo.restoreSeats.mockResolvedValue(sampleEvent);

      await expect(
        bookingService.bookTickets(ownerId, eventId, { tickets: 3 }),
      ).rejects.toThrow('DB write error');

      expect(inventoryRepo.restoreSeats).toHaveBeenCalledWith(eventId, 3);
    });
  });

  describe('getMyBookings', () => {
    it('returns bookings with event details for the authenticated user', async () => {
      const bookingsWithEvent: BookingWithEvent[] = [
        {
          ...sampleBooking,
          event: {
            id: sampleEvent.id,
            eventCode: sampleEvent.eventCode,
            name: sampleEvent.name,
            venue: sampleEvent.venue,
            category: sampleEvent.category,
            dateTime: sampleEvent.dateTime,
            ticketPrice: sampleEvent.ticketPrice,
            availableSeats: sampleEvent.availableSeats,
          },
        },
      ];
      bookingRepo.findByUserIdWithEvents.mockResolvedValue(bookingsWithEvent);

      const result = await bookingService.getMyBookings(ownerId);

      expect(bookingRepo.findByUserIdWithEvents).toHaveBeenCalledWith(ownerId);
      expect(result).toHaveLength(1);
      expect(result[0].event?.eventCode).toBe('EVT-301');
    });
  });

  describe('cancelBooking', () => {
    it('cancels confirmed booking owned by user and restores seats once', async () => {
      bookingRepo.findById.mockResolvedValue(sampleBooking);
      inventoryRepo.findEventById.mockResolvedValue(sampleEvent);
      bookingRepo.cancelConfirmedById.mockResolvedValue({
        ...sampleBooking,
        status: 'cancelled',
      });
      inventoryRepo.restoreSeats.mockResolvedValue({
        ...sampleEvent,
        availableSeats: 53,
      });

      const cancelled = await bookingService.cancelBooking(ownerId, bookingId);

      expect(bookingRepo.cancelConfirmedById).toHaveBeenCalledWith(
        bookingId,
        ownerId,
      );
      expect(inventoryRepo.restoreSeats).toHaveBeenCalledWith(eventId, 3);
      expect(cancelled.status).toBe('cancelled');
    });

    it('rejects invalid bookingId with ValidationError', async () => {
      await expect(
        bookingService.cancelBooking(ownerId, 'invalid-id'),
      ).rejects.toThrow(ValidationError);
    });

    it('throws NotFoundError when booking does not exist', async () => {
      bookingRepo.findById.mockResolvedValue(null);

      await expect(
        bookingService.cancelBooking(ownerId, bookingId),
      ).rejects.toThrow(NotFoundError);
    });

    it('throws ForbiddenError when another user attempts to cancel a booking', async () => {
      bookingRepo.findById.mockResolvedValue(sampleBooking);

      await expect(
        bookingService.cancelBooking(otherUserId, bookingId),
      ).rejects.toThrow(ForbiddenError);

      expect(bookingRepo.cancelConfirmedById).not.toHaveBeenCalled();
      expect(inventoryRepo.restoreSeats).not.toHaveBeenCalled();
    });

    it('rejects cancellation after event start with ValidationError', async () => {
      bookingRepo.findById.mockResolvedValue(sampleBooking);
      inventoryRepo.findEventById.mockResolvedValue({
        ...sampleEvent,
        dateTime: pastDate,
      });

      await expect(
        bookingService.cancelBooking(ownerId, bookingId),
      ).rejects.toThrow(ValidationError);

      expect(bookingRepo.cancelConfirmedById).not.toHaveBeenCalled();
      expect(inventoryRepo.restoreSeats).not.toHaveBeenCalled();
    });

    it('throws ConflictError if booking is already cancelled or loses concurrent cancel race', async () => {
      bookingRepo.findById.mockResolvedValue({
        ...sampleBooking,
        status: 'cancelled',
      });
      inventoryRepo.findEventById.mockResolvedValue(sampleEvent);

      await expect(
        bookingService.cancelBooking(ownerId, bookingId),
      ).rejects.toThrow(ConflictError);

      bookingRepo.findById.mockResolvedValue(sampleBooking);
      bookingRepo.cancelConfirmedById.mockResolvedValue(null);

      await expect(
        bookingService.cancelBooking(ownerId, bookingId),
      ).rejects.toThrow(ConflictError);

      expect(inventoryRepo.restoreSeats).not.toHaveBeenCalled();
    });
  });
});

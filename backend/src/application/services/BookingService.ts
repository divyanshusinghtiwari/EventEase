import {
  PublicBooking,
  PublicBookingWithEvent,
  toPublicBooking,
  toPublicBookingWithEvent,
} from '../../domain/entities/Booking';
import { PublicEvent, toPublicEvent } from '../../domain/entities/Event';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/AppErrors';
import { IBookingRepository } from '../../domain/repositories/IBookingRepository';
import { IEventInventoryRepository } from '../../domain/repositories/IEventInventoryRepository';
import {
  validateBookTicketsInput,
  validateMongoObjectId,
} from '../validators/bookingValidators';

export interface BookTicketsResult {
  booking: PublicBooking;
  event: PublicEvent;
}

export class BookingService {
  constructor(
    private readonly bookingRepository: IBookingRepository,
    private readonly eventInventoryRepository: IEventInventoryRepository,
  ) {}

  async bookTickets(
    userId: string,
    eventId: string,
    rawInput: unknown,
  ): Promise<BookTicketsResult> {
    const validEventId = validateMongoObjectId(eventId, 'event ID');
    const { tickets } = validateBookTicketsInput(rawInput);

    const now = new Date();
    const event = await this.eventInventoryRepository.findEventById(validEventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }

    if (event.dateTime.getTime() <= now.getTime()) {
      throw new ValidationError('Cannot book tickets for a past event');
    }

    const reservedEvent = await this.eventInventoryRepository.reserveSeats(
      validEventId,
      tickets,
      now,
    );

    if (!reservedEvent) {
      const latest = await this.eventInventoryRepository.findEventById(validEventId);
      if (!latest) {
        throw new NotFoundError('Event not found');
      }
      if (latest.dateTime.getTime() <= Date.now()) {
        throw new ValidationError('Cannot book tickets for a past event');
      }
      throw new ConflictError('Not enough available seats');
    }

    const unitPriceSnapshot = reservedEvent.ticketPrice;
    const totalPrice = Math.round(tickets * unitPriceSnapshot * 100) / 100;
    const bookedAt = new Date();

    let compensated = false;
    try {
      const createdBooking = await this.bookingRepository.create({
        userId,
        eventId: validEventId,
        tickets,
        unitPriceSnapshot,
        totalPrice,
        bookedAt,
        status: 'confirmed',
      });

      return {
        booking: toPublicBooking(createdBooking),
        event: toPublicEvent(reservedEvent),
      };
    } catch (error) {
      if (!compensated) {
        compensated = true;
        try {
          await this.eventInventoryRepository.restoreSeats(validEventId, tickets);
        } catch (compensationError) {
          if (process.env.NODE_ENV !== 'test') {
            console.error(
              'Failed to compensate seat reservation after booking write error:',
              compensationError,
            );
          }
        }
      }
      throw error;
    }
  }

  async getMyBookings(userId: string): Promise<PublicBookingWithEvent[]> {
    const bookings = await this.bookingRepository.findByUserIdWithEvents(userId);
    return bookings.map(toPublicBookingWithEvent);
  }

  async cancelBooking(userId: string, bookingId: string): Promise<PublicBooking> {
    const validBookingId = validateMongoObjectId(bookingId, 'booking ID');

    const booking = await this.bookingRepository.findById(validBookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }

    if (booking.userId !== userId) {
      throw new ForbiddenError('You can only cancel your own bookings');
    }

    const event = await this.eventInventoryRepository.findEventById(booking.eventId);
    if (!event) {
      throw new NotFoundError('Associated event not found');
    }

    if (event.dateTime.getTime() <= Date.now()) {
      throw new ValidationError('Cannot cancel booking after event has started');
    }

    if (booking.status === 'cancelled') {
      throw new ConflictError('Booking is already cancelled');
    }

    const cancelled = await this.bookingRepository.cancelConfirmedById(
      validBookingId,
      userId,
    );

    if (!cancelled) {
      throw new ConflictError('Booking is already cancelled');
    }

    await this.eventInventoryRepository.restoreSeats(booking.eventId, booking.tickets);

    return toPublicBooking(cancelled);
  }
}

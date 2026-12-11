import {
  Booking,
  BookingWithEvent,
  CreateBookingInput,
} from '../entities/Booking';

export interface IBookingRepository {
  create(data: CreateBookingInput): Promise<Booking>;
  findById(id: string): Promise<Booking | null>;
  findByUserIdWithEvents(userId: string): Promise<BookingWithEvent[]>;
  cancelConfirmedById(bookingId: string, userId: string): Promise<Booking | null>;
}

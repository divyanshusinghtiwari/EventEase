export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceSnapshot: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBookingInput {
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceSnapshot: number;
  totalPrice: number;
  bookedAt: Date;
  status: 'confirmed';
}

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  availableSeats: number;
}

export interface BookingWithEvent extends Booking {
  event: BookingEventSummary | null;
}

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceSnapshot: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicBookingWithEvent extends PublicBooking {
  event: BookingEventSummary | null;
}

export function toPublicBooking(booking: Booking): PublicBooking {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    unitPriceSnapshot: booking.unitPriceSnapshot,
    totalPrice: booking.totalPrice,
    bookedAt: booking.bookedAt,
    status: booking.status,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

export function toPublicBookingWithEvent(
  booking: BookingWithEvent,
): PublicBookingWithEvent {
  return {
    ...toPublicBooking(booking),
    event: booking.event
      ? {
          id: booking.event.id,
          eventCode: booking.event.eventCode,
          name: booking.event.name,
          venue: booking.event.venue,
          category: booking.event.category,
          dateTime: booking.event.dateTime,
          ticketPrice: booking.event.ticketPrice,
          availableSeats: booking.event.availableSeats,
        }
      : null,
  };
}

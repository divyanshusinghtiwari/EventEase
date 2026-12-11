import {
  Booking,
  BookingEventSummary,
  BookingWithEvent,
  CreateBookingInput,
} from '../../domain/entities/Booking';
import { IBookingRepository } from '../../domain/repositories/IBookingRepository';
import { EventDocument } from './models/EventModel';
import { BookingDocument, BookingModel } from './models/BookingModel';

function toDomainBooking(doc: BookingDocument): Booking {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    eventId: doc.eventId.toString(),
    tickets: doc.tickets,
    unitPriceSnapshot: doc.unitPriceSnapshot,
    totalPrice: doc.totalPrice,
    bookedAt: doc.bookedAt,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function isPopulatedEvent(value: unknown): value is EventDocument {
  return (
    typeof value === 'object' &&
    value !== null &&
    'eventCode' in value &&
    'name' in value
  );
}

function toEventSummary(doc: EventDocument): BookingEventSummary {
  return {
    id: doc._id.toString(),
    eventCode: doc.eventCode,
    name: doc.name,
    venue: doc.venue,
    category: doc.category,
    dateTime: doc.dateTime,
    ticketPrice: doc.ticketPrice,
    availableSeats: doc.availableSeats,
  };
}

export class MongoBookingRepository implements IBookingRepository {
  async create(data: CreateBookingInput): Promise<Booking> {
    const doc = await BookingModel.create({
      userId: data.userId,
      eventId: data.eventId,
      tickets: data.tickets,
      unitPriceSnapshot: data.unitPriceSnapshot,
      totalPrice: data.totalPrice,
      bookedAt: data.bookedAt,
      status: data.status,
    });

    return toDomainBooking(doc);
  }

  async findById(id: string): Promise<Booking | null> {
    const doc = await BookingModel.findById(id).exec();
    return doc ? toDomainBooking(doc) : null;
  }

  async findByUserIdWithEvents(userId: string): Promise<BookingWithEvent[]> {
    const docs = await BookingModel.find({ userId })
      .sort({ createdAt: -1 })
      .populate('eventId')
      .exec();

    return docs.map((doc) => {
      const rawEvent = doc.eventId as unknown;
      const populated = isPopulatedEvent(rawEvent) ? rawEvent : null;
      const eventId = populated ? populated._id.toString() : doc.eventId.toString();

      return {
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        eventId,
        tickets: doc.tickets,
        unitPriceSnapshot: doc.unitPriceSnapshot,
        totalPrice: doc.totalPrice,
        bookedAt: doc.bookedAt,
        status: doc.status,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        event: populated ? toEventSummary(populated) : null,
      };
    });
  }

  async cancelConfirmedById(
    bookingId: string,
    userId: string,
  ): Promise<Booking | null> {
    const doc = await BookingModel.findOneAndUpdate(
      {
        _id: bookingId,
        userId,
        status: 'confirmed',
      },
      {
        $set: { status: 'cancelled' },
      },
      { returnDocument: 'after' },
    ).exec();

    return doc ? toDomainBooking(doc) : null;
  }
}

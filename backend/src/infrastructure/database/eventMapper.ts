import { Event } from '../../domain/entities/Event';
import { EventDocument } from './models/EventModel';

export function toDomainEvent(doc: EventDocument): Event {
  return {
    id: doc._id.toString(),
    eventCode: doc.eventCode,
    name: doc.name,
    venue: doc.venue,
    category: doc.category,
    dateTime: doc.dateTime,
    ticketPrice: doc.ticketPrice,
    availableSeats: doc.availableSeats,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

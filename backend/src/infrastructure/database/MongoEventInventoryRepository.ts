import { Event } from '../../domain/entities/Event';
import { IEventInventoryRepository } from '../../domain/repositories/IEventInventoryRepository';
import { toDomainEvent } from './eventMapper';
import { EventModel } from './models/EventModel';

export class MongoEventInventoryRepository implements IEventInventoryRepository {
  async findEventById(id: string): Promise<Event | null> {
    const doc = await EventModel.findById(id).exec();
    return doc ? toDomainEvent(doc) : null;
  }

  async reserveSeats(
    eventId: string,
    tickets: number,
    now: Date,
  ): Promise<Event | null> {
    const doc = await EventModel.findOneAndUpdate(
      {
        _id: eventId,
        dateTime: { $gt: now },
        availableSeats: { $gte: tickets },
      },
      {
        $inc: { availableSeats: -tickets },
      },
      { returnDocument: 'after' },
    ).exec();

    return doc ? toDomainEvent(doc) : null;
  }

  async restoreSeats(eventId: string, tickets: number): Promise<Event | null> {
    const doc = await EventModel.findByIdAndUpdate(
      eventId,
      { $inc: { availableSeats: tickets } },
      { returnDocument: 'after' },
    ).exec();

    return doc ? toDomainEvent(doc) : null;
  }

  async addSeats(eventId: string, seats: number): Promise<Event | null> {
    const doc = await EventModel.findByIdAndUpdate(
      eventId,
      { $inc: { availableSeats: seats } },
      { returnDocument: 'after' },
    ).exec();

    return doc ? toDomainEvent(doc) : null;
  }
}

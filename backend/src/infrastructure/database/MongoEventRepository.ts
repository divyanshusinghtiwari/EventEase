import { QueryFilter } from 'mongoose';
import { CreateEventInput, Event, UpdateEventInput } from '../../domain/entities/Event';
import { ConflictError } from '../../domain/errors/AppErrors';
import {
  EventQueryResult,
  EventSearchFilters,
  IEventRepository,
  PaginationOptions,
} from '../../domain/repositories/IEventRepository';
import { EventDocument, EventModel } from './models/EventModel';
import { toDomainEvent } from './eventMapper';
import { isMongoDuplicateKeyError } from './mongoErrors';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class MongoEventRepository implements IEventRepository {
  async findById(id: string): Promise<Event | null> {
    const doc = await EventModel.findById(id).exec();
    return doc ? toDomainEvent(doc) : null;
  }

  async findByEventCode(eventCode: string): Promise<Event | null> {
    const doc = await EventModel.findOne({
      eventCode: eventCode.trim().toUpperCase(),
    }).exec();
    return doc ? toDomainEvent(doc) : null;
  }

  async create(data: CreateEventInput): Promise<Event> {
    try {
      const doc = await EventModel.create({
        eventCode: data.eventCode.trim().toUpperCase(),
        name: data.name,
        venue: data.venue,
        category: data.category,
        dateTime: data.dateTime,
        ticketPrice: data.ticketPrice,
        availableSeats: data.availableSeats,
      });
      return toDomainEvent(doc);
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictError('Event code already exists');
      }
      throw error;
    }
  }

  async findUpcoming(
    now: Date,
    pagination: PaginationOptions,
  ): Promise<EventQueryResult> {
    const query: QueryFilter<EventDocument> = {
      dateTime: { $gt: now },
    };
    return this.executePaginatedQuery(query, pagination);
  }

  async searchUpcoming(
    now: Date,
    filters: EventSearchFilters,
    pagination: PaginationOptions,
  ): Promise<EventQueryResult> {
    const dateConditions: Record<string, Date> = { $gt: now };
    if (filters.startDate) {
      dateConditions.$gte = filters.startDate;
    }
    if (filters.endDate) {
      dateConditions.$lte = filters.endDate;
    }

    const query: QueryFilter<EventDocument> = {
      dateTime: dateConditions,
    };

    if (filters.name) {
      query.name = { $regex: escapeRegex(filters.name), $options: 'i' };
    }
    if (filters.venue) {
      query.venue = { $regex: escapeRegex(filters.venue), $options: 'i' };
    }
    if (filters.category) {
      query.category = { $regex: escapeRegex(filters.category), $options: 'i' };
    }

    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      const priceConditions: Record<string, number> = {};
      if (filters.minPrice !== undefined) {
        priceConditions.$gte = filters.minPrice;
      }
      if (filters.maxPrice !== undefined) {
        priceConditions.$lte = filters.maxPrice;
      }
      query.ticketPrice = priceConditions;
    }

    return this.executePaginatedQuery(query, pagination);
  }

  async updateById(id: string, data: UpdateEventInput): Promise<Event | null> {
    try {
      const updatePayload: UpdateEventInput = { ...data };
      if (updatePayload.eventCode !== undefined) {
        updatePayload.eventCode = updatePayload.eventCode.trim().toUpperCase();
      }

      const doc = await EventModel.findByIdAndUpdate(
        id,
        { $set: updatePayload },
        { returnDocument: 'after', runValidators: true },
      ).exec();

      return doc ? toDomainEvent(doc) : null;
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictError('Event code already exists');
      }
      throw error;
    }
  }

  async deleteById(id: string): Promise<boolean> {
    const deleted = await EventModel.findByIdAndDelete(id).exec();
    return deleted !== null;
  }

  private async executePaginatedQuery(
    query: QueryFilter<EventDocument>,
    pagination: PaginationOptions,
  ): Promise<EventQueryResult> {
    const skip = (pagination.page - 1) * pagination.limit;

    const [docs, total] = await Promise.all([
      EventModel.find(query)
        .sort({ dateTime: 1 })
        .skip(skip)
        .limit(pagination.limit)
        .exec(),
      EventModel.countDocuments(query).exec(),
    ]);

    return {
      events: docs.map(toDomainEvent),
      total,
    };
  }
}

import { PublicEvent, toPublicEvent } from '../../domain/entities/Event';
import { ConflictError, NotFoundError } from '../../domain/errors/AppErrors';
import {
  IEventRepository,
  PaginationOptions,
} from '../../domain/repositories/IEventRepository';
import {
  validateCreateEventInput,
  validateEventId,
  validateEventSearchQuery,
  validatePaginationQuery,
  validateUpdateEventInput,
} from '../validators/eventValidators';

export interface PaginatedEventsResponse {
  events: PublicEvent[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function buildPaginatedResponse(
  events: PublicEvent[],
  total: number,
  pagination: PaginationOptions,
): PaginatedEventsResponse {
  return {
    events,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pagination.limit),
    },
  };
}

export class EventService {
  constructor(private readonly eventRepository: IEventRepository) {}

  async createEvent(rawInput: unknown): Promise<PublicEvent> {
    const input = validateCreateEventInput(rawInput);

    const existing = await this.eventRepository.findByEventCode(input.eventCode);
    if (existing) {
      throw new ConflictError('Event code already exists');
    }

    const created = await this.eventRepository.create(input);
    return toPublicEvent(created);
  }

  async listUpcomingEvents(query: {
    page?: unknown;
    limit?: unknown;
  }): Promise<PaginatedEventsResponse> {
    const pagination = validatePaginationQuery(query);
    const result = await this.eventRepository.findUpcoming(new Date(), pagination);

    return buildPaginatedResponse(
      result.events.map(toPublicEvent),
      result.total,
      pagination,
    );
  }

  async searchEvents(query: Record<string, unknown>): Promise<PaginatedEventsResponse> {
    const { filters, pagination } = validateEventSearchQuery(query);
    const result = await this.eventRepository.searchUpcoming(
      new Date(),
      filters,
      pagination,
    );

    return buildPaginatedResponse(
      result.events.map(toPublicEvent),
      result.total,
      pagination,
    );
  }

  async updateEvent(id: string, rawInput: unknown): Promise<PublicEvent> {
    const validId = validateEventId(id);
    const updates = validateUpdateEventInput(rawInput);

    const existing = await this.eventRepository.findById(validId);
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    if (updates.eventCode && updates.eventCode !== existing.eventCode) {
      const codeOwner = await this.eventRepository.findByEventCode(updates.eventCode);
      if (codeOwner && codeOwner.id !== validId) {
        throw new ConflictError('Event code already exists');
      }
    }

    const updated = await this.eventRepository.updateById(validId, updates);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    const validId = validateEventId(id);
    const deleted = await this.eventRepository.deleteById(validId);
    if (!deleted) {
      throw new NotFoundError('Event not found');
    }
  }
}

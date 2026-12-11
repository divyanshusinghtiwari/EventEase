import { CreateEventInput, Event, UpdateEventInput } from '../entities/Event';

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: Date;
  endDate?: Date;
  minPrice?: number;
  maxPrice?: number;
}

export interface PaginationOptions {
  page: number;
  limit: number;
}

export interface EventQueryResult {
  events: Event[];
  total: number;
}

export interface IEventRepository {
  findById(id: string): Promise<Event | null>;
  findByEventCode(eventCode: string): Promise<Event | null>;
  create(data: CreateEventInput): Promise<Event>;
  findUpcoming(now: Date, pagination: PaginationOptions): Promise<EventQueryResult>;
  searchUpcoming(
    now: Date,
    filters: EventSearchFilters,
    pagination: PaginationOptions,
  ): Promise<EventQueryResult>;
  updateById(id: string, data: UpdateEventInput): Promise<Event | null>;
  deleteById(id: string): Promise<boolean>;
}

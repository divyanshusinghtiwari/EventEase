import { CreateEventInput, UpdateEventInput } from '../../domain/entities/Event';
import { ValidationError } from '../../domain/errors/AppErrors';
import {
  EventSearchFilters,
  PaginationOptions,
} from '../../domain/repositories/IEventRepository';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

function requireObjectRecord(raw: unknown, message: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ValidationError(message);
  }
  return raw as Record<string, unknown>;
}

function validateRequiredText(
  value: unknown,
  fieldLabel: string,
  minLen: number,
  maxLen: number,
): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldLabel} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new ValidationError(
      `${fieldLabel} must be between ${minLen} and ${maxLen} characters`,
    );
  }
  return trimmed;
}

function validateEventCode(value: unknown): string {
  return validateRequiredText(value, 'Event code', 2, 40).toUpperCase();
}

function validateFutureDate(value: unknown): Date {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw new ValidationError('Event dateTime is required');
  }
  if (typeof value === 'string' && value.trim().length === 0) {
    throw new ValidationError('Event dateTime is required');
  }
  const parsed = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Event dateTime must be a valid date');
  }
  if (parsed.getTime() <= Date.now()) {
    throw new ValidationError('Event dateTime must be in the future');
  }
  return parsed;
}

function validateTicketPrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ValidationError('ticketPrice must be a non-negative number');
  }
  return value;
}

function validateAvailableSeats(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ValidationError('availableSeats must be a non-negative integer');
  }
  return value;
}

export function validateEventId(id: string): string {
  if (typeof id !== 'string' || !OBJECT_ID_REGEX.test(id)) {
    throw new ValidationError('Invalid event ID format');
  }
  return id;
}

export function validateCreateEventInput(raw: unknown): CreateEventInput {
  const input = requireObjectRecord(raw, 'Event payload must be an object');

  return {
    eventCode: validateEventCode(input.eventCode),
    name: validateRequiredText(input.name, 'Event name', 2, 150),
    venue: validateRequiredText(input.venue, 'Venue', 2, 150),
    category: validateRequiredText(input.category, 'Category', 2, 80),
    dateTime: validateFutureDate(input.dateTime),
    ticketPrice: validateTicketPrice(input.ticketPrice),
    availableSeats: validateAvailableSeats(input.availableSeats),
  };
}

export function validateUpdateEventInput(raw: unknown): UpdateEventInput {
  const input = requireObjectRecord(raw, 'Update payload must be an object');
  const updates: UpdateEventInput = {};

  if (input.eventCode !== undefined) {
    updates.eventCode = validateEventCode(input.eventCode);
  }
  if (input.name !== undefined) {
    updates.name = validateRequiredText(input.name, 'Event name', 2, 150);
  }
  if (input.venue !== undefined) {
    updates.venue = validateRequiredText(input.venue, 'Venue', 2, 150);
  }
  if (input.category !== undefined) {
    updates.category = validateRequiredText(input.category, 'Category', 2, 80);
  }
  if (input.dateTime !== undefined) {
    updates.dateTime = validateFutureDate(input.dateTime);
  }
  if (input.ticketPrice !== undefined) {
    updates.ticketPrice = validateTicketPrice(input.ticketPrice);
  }
  if (input.availableSeats !== undefined) {
    updates.availableSeats = validateAvailableSeats(input.availableSeats);
  }

  if (Object.keys(updates).length === 0) {
    throw new ValidationError('At least one valid event field must be provided for update');
  }

  return updates;
}

function parsePositiveInt(
  value: unknown,
  fieldLabel: string,
  defaultValue: number,
  maxValue?: number,
): number {
  if (value === undefined || value === '') {
    return defaultValue;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new ValidationError(`${fieldLabel} must be a positive integer`);
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num < 1) {
    throw new ValidationError(`${fieldLabel} must be a positive integer`);
  }
  if (maxValue !== undefined && num > maxValue) {
    throw new ValidationError(`${fieldLabel} must not exceed ${maxValue}`);
  }
  return num;
}

export function validatePaginationQuery(raw: {
  page?: unknown;
  limit?: unknown;
}): PaginationOptions {
  return {
    page: parsePositiveInt(raw.page, 'page', 1),
    limit: parsePositiveInt(raw.limit, 'limit', 10, 100),
  };
}

function parseOptionalSearchText(value: unknown, fieldLabel: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldLabel} must be a string`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseOptionalPrice(value: unknown, fieldLabel: string): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new ValidationError(`${fieldLabel} must be a non-negative number`);
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new ValidationError(`${fieldLabel} must be a non-negative number`);
  }
  return num;
}

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseOptionalDate(
  value: unknown,
  fieldLabel: string,
  boundary: 'start' | 'end' = 'start',
): Date | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }

    // Expand date-only filters (YYYY-MM-DD) in UTC so endDate covers the full selected day
    // without server-local timezone dependence.
    const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      const date =
        boundary === 'end'
          ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
          : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
      ) {
        throw new ValidationError(`${fieldLabel} must be a valid date`);
      }
      return date;
    }

    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      throw new ValidationError(`${fieldLabel} must be a valid date`);
    }
    return date;
  }
  if (value instanceof Date) {
    const date = new Date(value.getTime());
    if (Number.isNaN(date.getTime())) {
      throw new ValidationError(`${fieldLabel} must be a valid date`);
    }
    return date;
  }
  throw new ValidationError(`${fieldLabel} must be a valid date`);
}

export function validateEventSearchQuery(raw: Record<string, unknown>): {
  filters: EventSearchFilters;
  pagination: PaginationOptions;
} {
  const name = parseOptionalSearchText(raw.name, 'name');
  const venue = parseOptionalSearchText(raw.venue, 'venue');
  const category = parseOptionalSearchText(raw.category, 'category');
  const startDate = parseOptionalDate(raw.startDate, 'startDate', 'start');
  const endDate = parseOptionalDate(raw.endDate, 'endDate', 'end');
  const minPrice = parseOptionalPrice(raw.minPrice, 'minPrice');
  const maxPrice = parseOptionalPrice(raw.maxPrice, 'maxPrice');

  if (startDate && endDate && startDate.getTime() > endDate.getTime()) {
    throw new ValidationError('startDate must not be later than endDate');
  }

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new ValidationError('minPrice must not exceed maxPrice');
  }

  const filters: EventSearchFilters = {};
  if (name !== undefined) filters.name = name;
  if (venue !== undefined) filters.venue = venue;
  if (category !== undefined) filters.category = category;
  if (startDate !== undefined) filters.startDate = startDate;
  if (endDate !== undefined) filters.endDate = endDate;
  if (minPrice !== undefined) filters.minPrice = minPrice;
  if (maxPrice !== undefined) filters.maxPrice = maxPrice;

  const pagination = validatePaginationQuery({
    page: raw.page,
    limit: raw.limit,
  });

  return { filters, pagination };
}

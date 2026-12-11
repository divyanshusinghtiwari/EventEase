import { ValidationError } from '../../domain/errors/AppErrors';

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function validateMongoObjectId(id: string, label = 'ID'): string {
  if (typeof id !== 'string' || !OBJECT_ID_REGEX.test(id)) {
    throw new ValidationError(`Invalid ${label} format`);
  }
  return id;
}

function parsePositiveIntegerField(
  raw: unknown,
  fieldName: string,
  payloadLabel: string,
): number {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ValidationError(`${payloadLabel} payload must be an object`);
  }
  const value = (raw as Record<string, unknown>)[fieldName];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(`${fieldName} must be a positive integer`);
  }
  return value;
}

export function validateBookTicketsInput(raw: unknown): { tickets: number } {
  const tickets = parsePositiveIntegerField(raw, 'tickets', 'Booking');
  return { tickets };
}

export function validateAddSeatsInput(raw: unknown): { seats: number } {
  const seats = parsePositiveIntegerField(raw, 'seats', 'Add seats');
  return { seats };
}

import { vi } from 'vitest';

export interface MockUserDto {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  createdAt: string;
}

export interface MockEventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  availableSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface MockBookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPriceSnapshot: number;
  totalPrice: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  event?: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    dateTime: string;
    ticketPrice: number;
    availableSeats: number;
  } | null;
}

export function makeUser(overrides: Partial<MockUserDto> = {}): MockUserDto {
  return {
    id: '507f1f77bcf86cd799439011',
    name: 'Alice Buyer',
    email: 'alice@example.com',
    role: 'user',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makeEvent(overrides: Partial<MockEventDto> = {}): MockEventDto {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: '507f1f77bcf86cd799439022',
    eventCode: 'EVT-101',
    name: 'TypeScript Summit 2026',
    venue: 'Grand Convention Hall',
    category: 'Technology',
    dateTime: futureDate,
    ticketPrice: 75,
    availableSeats: 40,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function makeBooking(overrides: Partial<MockBookingDto> = {}): MockBookingDto {
  const event = makeEvent();
  return {
    id: '507f1f77bcf86cd799439033',
    userId: '507f1f77bcf86cd799439011',
    eventId: event.id,
    tickets: 2,
    unitPriceSnapshot: event.ticketPrice,
    totalPrice: event.ticketPrice * 2,
    bookedAt: '2026-12-10T12:00:00.000Z',
    status: 'confirmed',
    createdAt: '2026-12-10T12:00:00.000Z',
    updatedAt: '2026-12-10T12:00:00.000Z',
    event: {
      id: event.id,
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: event.dateTime,
      ticketPrice: event.ticketPrice,
      availableSeats: event.availableSeats,
    },
    ...overrides,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function seedAuthenticatedSession(user: MockUserDto, token = 'jwt-test-token') {
  localStorage.setItem('eventease_token', token);
  localStorage.setItem('eventease_user', JSON.stringify(user));
}

export function mockFetchImplementation(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(handler(url, init));
  });
}

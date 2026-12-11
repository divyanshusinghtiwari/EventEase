import { apiRequest } from './client';
import {
  AuthResponse,
  BookingItem,
  EventItem,
  EventsListResponse,
} from '../types/api';

export interface EventSearchParams {
  name?: string;
  venue?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
  page?: number;
  limit?: number;
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  availableSeats: number;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export const authApi = {
  register(payload: { name: string; email: string; password: string }) {
    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: payload,
    });
  },
  login(payload: { email: string; password: string }) {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: payload,
    });
  },
};

export const eventsApi = {
  list(page = 1, limit = 10) {
    const query = page === 1 && limit === 10 ? '' : `?page=${page}&limit=${limit}`;
    return apiRequest<EventsListResponse>(`/events${query}`);
  },
  search(params: EventSearchParams) {
    const qs = new URLSearchParams();
    if (params.name) qs.set('name', params.name);
    if (params.venue) qs.set('venue', params.venue);
    if (params.category) qs.set('category', params.category);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.minPrice !== undefined && params.minPrice !== '') {
      qs.set('minPrice', params.minPrice);
    }
    if (params.maxPrice !== undefined && params.maxPrice !== '') {
      qs.set('maxPrice', params.maxPrice);
    }
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));

    return apiRequest<EventsListResponse>(`/events/search?${qs.toString()}`);
  },
  create(payload: CreateEventPayload, token: string) {
    return apiRequest<{ event: EventItem }>('/events', {
      method: 'POST',
      body: payload,
      token,
    });
  },
  update(eventId: string, payload: UpdateEventPayload, token: string) {
    return apiRequest<{ event: EventItem }>(`/events/${eventId}`, {
      method: 'PUT',
      body: payload,
      token,
    });
  },
  remove(eventId: string, token: string) {
    return apiRequest<{ message: string }>(`/events/${eventId}`, {
      method: 'DELETE',
      token,
    });
  },
  addSeats(eventId: string, seats: number, token: string) {
    return apiRequest<{ event: EventItem }>(`/events/${eventId}/add-seats`, {
      method: 'POST',
      body: { seats },
      token,
    });
  },
};

export const bookingsApi = {
  book(eventId: string, tickets: number, token: string) {
    return apiRequest<{ booking: BookingItem; event: EventItem }>(
      `/events/${eventId}/book`,
      {
        method: 'POST',
        body: { tickets },
        token,
      },
    );
  },
  getMine(token: string) {
    return apiRequest<{ bookings: BookingItem[] }>('/bookings/me', {
      method: 'GET',
      token,
    });
  },
  cancel(bookingId: string, token: string) {
    return apiRequest<{ booking: BookingItem }>(`/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token,
    });
  },
};

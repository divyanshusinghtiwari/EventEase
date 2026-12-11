import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiRequest,
  getApiBaseUrl,
  registerUnauthorizedHandler,
} from '../../src/api/client';
import { bookingsApi, eventsApi } from '../../src/api/endpoints';
import {
  jsonResponse,
  makeEvent,
  mockFetchImplementation,
} from '../helpers/mockApi';

describe('Frontend API Client & Endpoints Contract (Phase 5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    registerUnauthorizedHandler(null);
  });

  it('uses configured VITE_API_BASE_URL without trailing slash and defaults to localhost:5000/api', () => {
    expect(getApiBaseUrl()).toBe('http://localhost:5000/api');

    vi.stubEnv('VITE_API_BASE_URL', 'https://api.eventease.example/api///');
    expect(getApiBaseUrl()).toBe('https://api.eventease.example/api');
  });

  it.each([
    [400, 'VALIDATION_ERROR', 'Invalid input'],
    [401, 'UNAUTHORIZED', 'Authentication token is required'],
    [403, 'FORBIDDEN', 'Insufficient permissions'],
    [404, 'NOT_FOUND', 'Event not found'],
    [409, 'CONFLICT', 'Not enough available seats'],
    [500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred'],
  ])(
    'parses backend %i error envelope consistently into ApiError',
    async (status, code, message) => {
      mockFetchImplementation(() =>
        jsonResponse({ error: { code, message } }, status),
      );

      await expect(apiRequest('/events')).rejects.toMatchObject({
        name: 'ApiError',
        status,
        code,
        message,
      });
    },
  );

  it('attaches Bearer token on authenticated calls and omits it on public calls', async () => {
    const fetchSpy = mockFetchImplementation(() =>
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    );

    await eventsApi.list();
    expect(fetchSpy).toHaveBeenLastCalledWith(
      'http://localhost:5000/api/events',
      expect.objectContaining({
        method: 'GET',
        headers: {},
      }),
    );

    await bookingsApi.getMine('jwt-secret-token');
    expect(fetchSpy).toHaveBeenLastCalledWith(
      'http://localhost:5000/api/bookings/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-secret-token',
        }),
      }),
    );
  });

  it('forwards exact backend search parameter names and parses pagination response', async () => {
    const event = makeEvent();
    const fetchSpy = mockFetchImplementation(() =>
      jsonResponse({
        events: [event],
        pagination: { page: 2, limit: 5, total: 6, totalPages: 2 },
      }),
    );

    const res = await eventsApi.search({
      name: 'Summit',
      venue: 'Hall',
      category: 'Tech',
      startDate: '2026-12-20',
      endDate: '2026-12-30',
      minPrice: '20',
      maxPrice: '150',
      page: 2,
      limit: 5,
    });

    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    const url = new URL(calledUrl);
    expect(url.pathname).toBe('/api/events/search');
    expect(url.searchParams.get('name')).toBe('Summit');
    expect(url.searchParams.get('venue')).toBe('Hall');
    expect(url.searchParams.get('category')).toBe('Tech');
    expect(url.searchParams.get('startDate')).toBe('2026-12-20');
    expect(url.searchParams.get('endDate')).toBe('2026-12-30');
    expect(url.searchParams.get('minPrice')).toBe('20');
    expect(url.searchParams.get('maxPrice')).toBe('150');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('limit')).toBe('5');
    expect(res.pagination.totalPages).toBe(2);
  });

  it('invokes registered unauthorized handler when an authenticated request receives 401', async () => {
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);

    mockFetchImplementation(() =>
      jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } },
        401,
      ),
    );

    await expect(bookingsApi.getMine('expired-jwt')).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not invoke unauthorized handler for public 401 or authenticated 403 responses', async () => {
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);

    mockFetchImplementation(() =>
      jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } },
        401,
      ),
    );
    await expect(apiRequest('/auth/login', { method: 'POST', body: {} })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(onUnauthorized).not.toHaveBeenCalled();

    mockFetchImplementation(() =>
      jsonResponse(
        { error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } },
        403,
      ),
    );
    await expect(
      eventsApi.remove('507f1f77bcf86cd799439011', 'valid-user-jwt'),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

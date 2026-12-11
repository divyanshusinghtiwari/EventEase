import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { AppRoutes } from '../../src/App';
import {
  jsonResponse,
  makeEvent,
  makeUser,
  mockFetchImplementation,
  seedAuthenticatedSession,
} from '../helpers/mockApi';

describe('Session Expiry & Full Admin Edit Contract (Phase 5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('clears stored session and redirects to /login when an authenticated request fails with 401', async () => {
    seedAuthenticatedSession(makeUser(), 'expired-jwt-token');

    mockFetchImplementation((url) => {
      if (url.endsWith('/api/bookings/me')) {
        return jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } },
          401,
        );
      }
      return jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    });

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });

    expect(localStorage.getItem('eventease_token')).toBeNull();
    expect(localStorage.getItem('eventease_user')).toBeNull();
  });

  it('allows admin to edit all required event fields including eventCode, category, dateTime, and availableSeats', async () => {
    seedAuthenticatedSession(
      makeUser({ role: 'admin', name: 'Admin Contract' }),
      'admin-jwt',
    );

    const initialEvent = makeEvent({
      id: 'evt-edit-all',
      eventCode: 'EVT-OLD',
      name: 'Old Event',
      venue: 'Old Venue',
      category: 'Music',
      ticketPrice: 40,
      availableSeats: 25,
    });

    const fetchSpy = mockFetchImplementation((url, init) => {
      if (url.endsWith('/api/events') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          events: [initialEvent],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        });
      }
      if (url.endsWith('/api/events/evt-edit-all') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        return jsonResponse({
          event: { ...initialEvent, ...body },
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Old Event')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /edit/i }));

    const editCodeInput = screen.getByLabelText(/edit event code/i);
    const editNameInput = screen.getByLabelText(/edit event name/i);
    const editVenueInput = screen.getByLabelText(/edit venue/i);
    const editCategoryInput = screen.getByLabelText(/edit category/i);
    const editDateInput = screen.getByLabelText(/edit date.*time/i);
    const editPriceInput = screen.getByLabelText(/edit ticket price/i);
    const editSeatsInput = screen.getByLabelText(/edit available seats/i);

    const newFutureLocal = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 16);

    await user.clear(editCodeInput);
    await user.type(editCodeInput, 'EVT-NEW-CODE');
    await user.clear(editNameInput);
    await user.type(editNameInput, 'New Event Name');
    await user.clear(editVenueInput);
    await user.type(editVenueInput, 'New Venue');
    await user.clear(editCategoryInput);
    await user.type(editCategoryInput, 'Technology');
    await user.clear(editDateInput);
    await user.type(editDateInput, newFutureLocal);
    await user.clear(editPriceInput);
    await user.type(editPriceInput, '99');
    await user.clear(editSeatsInput);
    await user.type(editSeatsInput, '80');

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/api/events/evt-edit-all'),
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"eventCode":"EVT-NEW-CODE"'),
        }),
      );
      expect(screen.getByText('New Event Name')).toBeInTheDocument();
    });

    const putCall = fetchSpy.mock.calls.find(
      ([u, init]) =>
        String(u).includes('/api/events/evt-edit-all') && init?.method === 'PUT',
    );
    const sentBody = JSON.parse(String(putCall?.[1]?.body));
    expect(sentBody).toEqual({
      eventCode: 'EVT-NEW-CODE',
      name: 'New Event Name',
      venue: 'New Venue',
      category: 'Technology',
      dateTime: new Date(newFutureLocal).toISOString(),
      ticketPrice: 99,
      availableSeats: 80,
    });
  });
});

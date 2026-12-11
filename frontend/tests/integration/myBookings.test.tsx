import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { AppRoutes } from '../../src/App';
import {
  jsonResponse,
  makeBooking,
  makeUser,
  mockFetchImplementation,
  seedAuthenticatedSession,
} from '../helpers/mockApi';

describe('My Bookings Page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderBookingsRoute() {
    return render(
      <MemoryRouter initialEntries={['/bookings']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('redirects unauthenticated users away from /bookings', async () => {
    mockFetchImplementation(() =>
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    );

    renderBookingsRoute();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /log ?in|sign in/i })).toBeInTheDocument();
    });
  });

  it('displays user bookings with confirmed and cancelled statuses and requires confirmation before cancelling', async () => {
    seedAuthenticatedSession(makeUser(), 'user-jwt-token');

    const confirmedBooking = makeBooking({
      id: 'booking-1',
      tickets: 2,
      totalPrice: 150,
      status: 'confirmed',
    });
    const cancelledBooking = makeBooking({
      id: 'booking-2',
      tickets: 1,
      totalPrice: 75,
      status: 'cancelled',
      event: {
        id: 'evt-2',
        eventCode: 'EVT-202',
        name: 'Acoustic Night',
        venue: 'City Club',
        category: 'Music',
        dateTime: new Date(Date.now() + 9 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 75,
        availableSeats: 20,
      },
    });

    const fetchSpy = mockFetchImplementation((url, init) => {
      if (url.endsWith('/api/bookings/me')) {
        return jsonResponse({ bookings: [confirmedBooking, cancelledBooking] });
      }
      if (url.endsWith('/api/bookings/booking-1/cancel') && init?.method === 'POST') {
        return jsonResponse({
          booking: { ...confirmedBooking, status: 'cancelled' },
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderBookingsRoute();

    await waitFor(() => {
      expect(screen.getByText('TypeScript Summit 2026')).toBeInTheDocument();
      expect(screen.getByText('Acoustic Night')).toBeInTheDocument();
    });

    expect(screen.getByText(/confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/cancelled/i)).toBeInTheDocument();

    // Only one cancel button for the confirmed booking (not for already cancelled)
    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);

    // Click Cancel Booking -> must require confirmation before calling API
    await user.click(cancelButtons[0]);
    expect(fetchSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('/cancel'),
      expect.anything(),
    );

    const confirmBtn = screen.getByRole('button', { name: /confirm cancellation/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/api/bookings/booking-1/cancel'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer user-jwt-token',
          }),
        }),
      );
      expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
    });
  });

  it('displays error alert when cancellation fails', async () => {
    seedAuthenticatedSession(makeUser(), 'user-jwt-token');
    const confirmedBooking = makeBooking({ id: 'booking-err', status: 'confirmed' });

    mockFetchImplementation((url, init) => {
      if (url.endsWith('/api/bookings/me')) {
        return jsonResponse({ bookings: [confirmedBooking] });
      }
      if (url.endsWith('/api/bookings/booking-err/cancel') && init?.method === 'POST') {
        return jsonResponse(
          { error: { code: 'VALIDATION_ERROR', message: 'Cannot cancel booking after event has started' } },
          400,
        );
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderBookingsRoute();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Cannot cancel booking after event has started/i,
      );
    });
  });
});

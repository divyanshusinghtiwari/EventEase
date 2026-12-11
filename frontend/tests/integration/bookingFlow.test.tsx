import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { EventsPage } from '../../src/pages/EventsPage';
import {
  jsonResponse,
  makeBooking,
  makeEvent,
  makeUser,
  mockFetchImplementation,
  seedAuthenticatedSession,
} from '../helpers/mockApi';

describe('Booking Flow (EventsPage)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderAuthenticatedEventsPage() {
    seedAuthenticatedSession(makeUser(), 'user-jwt-token');
    return render(
      <MemoryRouter>
        <AuthProvider>
          <EventsPage />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('defaults ticket quantity to 1 and rejects zero, negative, and fractional quantities', async () => {
    const event = makeEvent({ availableSeats: 10, ticketPrice: 50 });
    const fetchSpy = mockFetchImplementation((url) => {
      if (url.includes('/api/events')) {
        return jsonResponse({
          events: [event],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderAuthenticatedEventsPage();

    await waitFor(() => {
      expect(screen.getByText(event.name)).toBeInTheDocument();
    });

    const quantityInput = screen.getByLabelText(/tickets|quantity/i) as HTMLInputElement;
    expect(quantityInput.value).toBe('1');

    const bookButton = screen.getByRole('button', { name: /book/i });

    for (const badQty of ['0', '-2', '1.5']) {
      await user.clear(quantityInput);
      await user.type(quantityInput, badQty);
      await user.click(bookButton);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    }

    expect(fetchSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('/book'),
      expect.anything(),
    );
  });

  it('submits booking with Bearer token, updates available seats, and prevents duplicate pending submits', async () => {
    const event = makeEvent({ availableSeats: 10, ticketPrice: 60 });
    let resolveBook!: (res: Response) => void;

    const fetchSpy = mockFetchImplementation((url, init) => {
      if (url.endsWith(`/api/events/${event.id}/book`) && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveBook = resolve;
        });
      }
      return jsonResponse({
        events: [event],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    });

    const user = userEvent.setup();
    renderAuthenticatedEventsPage();

    await waitFor(() => {
      expect(screen.getByText(event.name)).toBeInTheDocument();
    });

    const quantityInput = screen.getByLabelText(/tickets|quantity/i);
    await user.clear(quantityInput);
    await user.type(quantityInput, '3');

    const bookButton = screen.getByRole('button', { name: /book/i });
    await user.click(bookButton);

    expect(bookButton).toBeDisabled();
    await user.click(bookButton);

    const bookCalls = fetchSpy.mock.calls.filter(([u]) =>
      String(u).includes('/book'),
    );
    expect(bookCalls).toHaveLength(1);
    expect(bookCalls[0][1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer user-jwt-token',
        }),
        body: JSON.stringify({ tickets: 3 }),
      }),
    );

    const updatedEvent = { ...event, availableSeats: 7 };
    const createdBooking = makeBooking({
      eventId: event.id,
      tickets: 3,
      unitPriceSnapshot: 60,
      totalPrice: 180,
    });
    resolveBook(jsonResponse({ booking: createdBooking, event: updatedEvent }, 201));

    await waitFor(() => {
      expect(screen.getByText(/7/)).toBeInTheDocument();
      expect(screen.getByText(/booking confirmed|booked/i)).toBeInTheDocument();
    });
  });

  it('displays server error message when seats are insufficient or booking fails', async () => {
    const event = makeEvent({ availableSeats: 2 });
    mockFetchImplementation((url, init) => {
      if (url.endsWith(`/api/events/${event.id}/book`) && init?.method === 'POST') {
        return jsonResponse(
          { error: { code: 'CONFLICT', message: 'Not enough available seats' } },
          409,
        );
      }
      return jsonResponse({
        events: [event],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    });

    const user = userEvent.setup();
    renderAuthenticatedEventsPage();

    await waitFor(() => {
      expect(screen.getByText(event.name)).toBeInTheDocument();
    });

    const quantityInput = screen.getByLabelText(/tickets|quantity/i);
    await user.clear(quantityInput);
    await user.type(quantityInput, '5');
    await user.click(screen.getByRole('button', { name: /book/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Not enough available seats/i,
      );
    });
  });
});

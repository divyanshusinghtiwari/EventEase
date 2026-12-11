import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { EventsPage } from '../../src/pages/EventsPage';
import {
  jsonResponse,
  makeEvent,
  makeUser,
  mockFetchImplementation,
  seedAuthenticatedSession,
} from '../helpers/mockApi';

describe('Event Dashboard (EventsPage)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderEventsPage() {
    return render(
      <MemoryRouter>
        <AuthProvider>
          <EventsPage />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('shows loading state and then renders upcoming event cards with all required fields', async () => {
    let resolveFetch!: (value: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    renderEventsPage();
    expect(screen.getByRole('status')).toBeInTheDocument();

    const event = makeEvent({
      eventCode: 'EVT-2026',
      name: 'Cloud Engineering Conf',
      venue: 'Metro Arena',
      category: 'Technology',
      ticketPrice: 120,
      availableSeats: 45,
    });

    resolveFetch(
      jsonResponse({
        events: [event],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('Cloud Engineering Conf')).toBeInTheDocument();
    });

    expect(screen.getByText(/Metro Arena/i)).toBeInTheDocument();
    expect(screen.getByText(/Technology/i)).toBeInTheDocument();
    expect(screen.getByText(/\$?120/)).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
  });

  it('shows empty state when no events are returned and error state on API failure', async () => {
    mockFetchImplementation(() =>
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    );

    const { unmount } = renderEventsPage();
    await waitFor(() => {
      expect(screen.getByText(/no upcoming events/i)).toBeInTheDocument();
    });
    unmount();

    mockFetchImplementation(() =>
      jsonResponse({ error: { code: 'SERVER_ERROR', message: 'Failed to load events' } }, 500),
    );
    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Failed to load events/i);
    });
  });

  it('disables booking for sold-out events and past events', async () => {
    seedAuthenticatedSession(makeUser());

    const soldOutEvent = makeEvent({
      id: '507f1f77bcf86cd799439021',
      eventCode: 'EVT-SOLD',
      name: 'Sold Out Show',
      availableSeats: 0,
    });
    const pastEvent = makeEvent({
      id: '507f1f77bcf86cd799439022',
      eventCode: 'EVT-PAST',
      name: 'Already Ended Show',
      dateTime: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      availableSeats: 15,
    });

    mockFetchImplementation(() =>
      jsonResponse({
        events: [soldOutEvent, pastEvent],
        pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
      }),
    );

    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByText('Sold Out Show')).toBeInTheDocument();
      expect(screen.getByText('Already Ended Show')).toBeInTheDocument();
    });

    const bookButtons = screen.queryAllByRole('button', { name: /book/i });
    bookButtons.forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });

  it('sends search query parameters to /api/events/search and supports pagination', async () => {
    const fetchSpy = mockFetchImplementation((url) => {
      if (url.includes('/api/events/search')) {
        return jsonResponse({
          events: [makeEvent({ name: 'Jazz Night' })],
          pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
        });
      }
      if (url.includes('page=2')) {
        return jsonResponse({
          events: [makeEvent({ id: 'evt-p2', eventCode: 'EVT-P2', name: 'Page 2 Concert' })],
          pagination: { page: 2, limit: 1, total: 2, totalPages: 2 },
        });
      }
      return jsonResponse({
        events: [makeEvent({ name: 'Page 1 Concert' })],
        pagination: { page: 1, limit: 1, total: 2, totalPages: 2 },
      });
    });

    const user = userEvent.setup();
    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByText('Page 1 Concert')).toBeInTheDocument();
    });

    // Pagination next page
    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => {
      expect(screen.getByText('Page 2 Concert')).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/events?page=2'),
      expect.anything(),
    );

    // Search filters
    await user.type(screen.getByLabelText(/event name|search/i), 'Jazz');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    await user.type(screen.getByLabelText(/min price/i), '20');
    await user.type(screen.getByLabelText(/max price/i), '100');
    await user.click(screen.getByRole('button', { name: /search|apply filters/i }));

    await waitFor(() => {
      expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/events\/search\?.*name=Jazz.*category=Music.*minPrice=20.*maxPrice=100/),
      expect.anything(),
    );
  });
});

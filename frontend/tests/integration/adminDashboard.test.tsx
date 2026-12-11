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

describe('Admin Event Management Dashboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderAdminRoute() {
    return render(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('blocks normal users from accessing /admin', async () => {
    seedAuthenticatedSession(makeUser({ role: 'user' }), 'user-token');
    mockFetchImplementation(() =>
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    );

    renderAdminRoute();

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /admin.*events|manage events/i })).not.toBeInTheDocument();
    });
  });

  it('allows admin to create, edit, add seats, and delete events while validating inputs and showing API errors', async () => {
    seedAuthenticatedSession(makeUser({ role: 'admin', name: 'Platform Admin' }), 'admin-token');

    let currentEvents = [
      makeEvent({
        id: 'evt-1',
        eventCode: 'EVT-101',
        name: 'Existing Summit',
        venue: 'Hall A',
        category: 'Tech',
        ticketPrice: 50,
        availableSeats: 20,
      }),
    ];

    const fetchSpy = mockFetchImplementation((url, init) => {
      if (url.endsWith('/api/events') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          events: currentEvents,
          pagination: { page: 1, limit: 10, total: currentEvents.length, totalPages: 1 },
        });
      }
      if (url.endsWith('/api/events') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        if (body.eventCode === 'EVT-DUP') {
          return jsonResponse(
            { error: { code: 'CONFLICT', message: 'Event code already exists' } },
            409,
          );
        }
        const created = makeEvent({
          id: 'evt-2',
          ...body,
          eventCode: String(body.eventCode).toUpperCase(),
        });
        currentEvents = [...currentEvents, created];
        return jsonResponse({ event: created }, 201);
      }
      if (url.endsWith('/api/events/evt-1') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body));
        currentEvents = currentEvents.map((e) =>
          e.id === 'evt-1' ? { ...e, ...body } : e,
        );
        return jsonResponse({ event: currentEvents[0] }, 200);
      }
      if (url.endsWith('/api/events/evt-1/add-seats') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        currentEvents = currentEvents.map((e) =>
          e.id === 'evt-1' ? { ...e, availableSeats: e.availableSeats + body.seats } : e,
        );
        return jsonResponse({ event: currentEvents[0] }, 200);
      }
      if (url.endsWith('/api/events/evt-1') && init?.method === 'DELETE') {
        currentEvents = currentEvents.filter((e) => e.id !== 'evt-1');
        return jsonResponse({ message: 'Event deleted successfully' }, 200);
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderAdminRoute();

    await waitFor(() => {
      expect(screen.getByText('Existing Summit')).toBeInTheDocument();
    });

    // Validation on empty/invalid create submit
    await user.click(screen.getByRole('button', { name: /create event/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // API error display on duplicate eventCode
    const futureLocal = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 16);

    await user.type(screen.getByLabelText(/event code/i), 'EVT-DUP');
    await user.type(screen.getByLabelText(/event name/i), 'New Conf');
    await user.type(screen.getByLabelText(/venue/i), 'Center');
    await user.type(screen.getByLabelText(/category/i), 'Tech');
    await user.type(screen.getByLabelText(/date.*time/i), futureLocal);
    await user.clear(screen.getByLabelText(/ticket price/i));
    await user.type(screen.getByLabelText(/ticket price/i), '100');
    await user.clear(screen.getByLabelText(/available seats/i));
    await user.type(screen.getByLabelText(/available seats/i), '50');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Event code already exists/i);
    });

    // Successful create
    const codeInput = screen.getByLabelText(/event code/i);
    await user.clear(codeInput);
    await user.type(codeInput, 'EVT-NEW');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(screen.getByText('New Conf')).toBeInTheDocument();
    });

    // Add seats to existing event
    const addSeatsInput = screen.getAllByLabelText(/seats to add/i)[0];
    await user.clear(addSeatsInput);
    await user.type(addSeatsInput, '15');
    await user.click(screen.getAllByRole('button', { name: /add seats/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/35/)).toBeInTheDocument();
    });

    // Edit existing event
    await user.click(screen.getAllByRole('button', { name: /edit/i })[0]);
    const editNameInput = screen.getByLabelText(/edit event name/i);
    await user.clear(editNameInput);
    await user.type(editNameInput, 'Updated Summit');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Updated Summit')).toBeInTheDocument();
    });

    // Delete existing event
    await user.click(screen.getAllByRole('button', { name: /delete/i })[0]);

    await waitFor(() => {
      expect(screen.queryByText('Updated Summit')).not.toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/events/evt-1'),
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          Authorization: 'Bearer admin-token',
        }),
      }),
    );
  });

  it('supports pagination (first page, next page, last page, previous page), empty results, and search filters', async () => {
    seedAuthenticatedSession(makeUser({ role: 'admin', name: 'Platform Admin' }), 'admin-token');

    const page1Events = [
      makeEvent({ id: 'p1-1', eventCode: 'ADM-001', name: 'Page One Alpha' }),
      makeEvent({ id: 'p1-2', eventCode: 'ADM-002', name: 'Page One Beta' }),
    ];
    const page2Events = [
      makeEvent({ id: 'p2-1', eventCode: 'ADM-003', name: 'Page Two Gamma' }),
    ];
    const filteredEvents = [
      makeEvent({ id: 'f-1', eventCode: 'FLT-001', name: 'Filtered Jazz Summit', category: 'Music' }),
    ];

    const fetchSpy = mockFetchImplementation((url) => {
      const parsed = new URL(url, 'http://localhost');
      if (parsed.pathname === '/api/events/search') {
        const nameParam = parsed.searchParams.get('name');
        const pageParam = Number(parsed.searchParams.get('page') || '1');
        if (nameParam === 'Nonexistent') {
          return jsonResponse({
            events: [],
            pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
          });
        }
        return jsonResponse({
          events: filteredEvents,
          pagination: { page: pageParam, limit: 10, total: 1, totalPages: 1 },
        });
      }

      if (parsed.pathname === '/api/events') {
        const pageParam = Number(parsed.searchParams.get('page') || '1');
        if (pageParam === 2) {
          return jsonResponse({
            events: page2Events,
            pagination: { page: 2, limit: 10, total: 11, totalPages: 2 },
          });
        }
        return jsonResponse({
          events: page1Events,
          pagination: { page: 1, limit: 10, total: 11, totalPages: 2 },
        });
      }

      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderAdminRoute();

    // First page
    await waitFor(() => {
      expect(screen.getByText('Page One Alpha')).toBeInTheDocument();
    });
    expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();

    const prevBtn = screen.getByRole('button', { name: /previous/i });
    const nextBtn = screen.getByRole('button', { name: /next/i });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    // Next / last page
    await user.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText('Page Two Gamma')).toBeInTheDocument();
    });
    expect(screen.getByText(/Page 2 of 2/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/events?page=2&limit=10'),
      expect.anything(),
    );

    // Previous page returns to page 1
    await user.click(screen.getByRole('button', { name: /previous/i }));
    await waitFor(() => {
      expect(screen.getByText('Page One Alpha')).toBeInTheDocument();
    });

    // Search/filter resets to page 1 and uses /api/events/search with page & limit
    const searchNameInput = screen.getByLabelText(/filter title/i);
    await user.type(searchNameInput, 'Jazz');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(screen.getByText('Filtered Jazz Summit')).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/events\/search\?.*name=Jazz.*page=1.*limit=10/),
      expect.anything(),
    );

    // Empty search result
    await user.clear(searchNameInput);
    await user.type(searchNameInput, 'Nonexistent');
    await user.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events found/i)).toBeInTheDocument();
    });
  });
});

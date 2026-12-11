import { FormEvent, useCallback, useEffect, useState } from 'react';
import { bookingsApi, eventsApi, EventSearchParams } from '../api/endpoints';
import { EventCard } from '../features/events/EventCard';
import {
  ErrorAlert,
  LoadingSpinner,
  SuccessAlert,
} from '../components/StatusFeedback';
import { useAuth } from '../context/AuthContext';
import { EventItem, PaginationMeta } from '../types/api';

const INITIAL_FILTERS = {
  name: '',
  venue: '',
  category: '',
  minPrice: '',
  maxPrice: '',
  startDate: '',
  endDate: '',
};

export function EventsPage() {
  const { isAuthenticated, token } = useAuth();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [activeSearch, setActiveSearch] = useState<EventSearchParams | null>(null);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);
  const [pendingEventId, setPendingEventId] = useState<string | null>(null);

  const fetchEvents = useCallback(
    async (
      targetPage: number,
      searchParams: EventSearchParams | null,
      isCancelled?: () => boolean,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const res = searchParams
          ? await eventsApi.search({ ...searchParams, page: targetPage, limit: 10 })
          : await eventsApi.list(targetPage, 10);
        if (isCancelled?.()) return;
        setEvents(Array.isArray(res?.events) ? res.events : []);
        setPagination(
          res?.pagination ?? { page: 1, limit: 10, total: 0, totalPages: 0 },
        );
      } catch (err) {
        if (isCancelled?.()) return;
        setError(err instanceof Error ? err.message : 'Failed to load events.');
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void fetchEvents(page, activeSearch, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchEvents, page, activeSearch]);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBookingError(null);
    setBookingSuccess(null);

    const nextSearch: EventSearchParams = {};
    if (filters.name.trim()) nextSearch.name = filters.name.trim();
    if (filters.venue.trim()) nextSearch.venue = filters.venue.trim();
    if (filters.category.trim()) nextSearch.category = filters.category.trim();
    if (filters.minPrice.trim()) nextSearch.minPrice = filters.minPrice.trim();
    if (filters.maxPrice.trim()) nextSearch.maxPrice = filters.maxPrice.trim();
    if (filters.startDate.trim()) nextSearch.startDate = filters.startDate.trim();
    if (filters.endDate.trim()) nextSearch.endDate = filters.endDate.trim();

    const hasFilters = Object.keys(nextSearch).length > 0;
    setPage(1);
    setActiveSearch(hasFilters ? nextSearch : null);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
    setActiveSearch(null);
  };

  const handleBook = async (eventId: string, tickets: number) => {
    if (!token || pendingEventId) {
      return;
    }

    setBookingError(null);
    setBookingSuccess(null);
    setPendingEventId(eventId);

    try {
      const result = await bookingsApi.book(eventId, tickets, token);
      setEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? result.event : ev)),
      );
      setBookingSuccess(
        `Booking confirmed for ${result.event.name} (${result.booking.tickets} ticket(s), total $${result.booking.totalPrice.toFixed(2)}).`,
      );
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to complete booking.',
      );
    } finally {
      setPendingEventId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-slate-900">Upcoming Events</h1>
        <p className="text-sm text-slate-600">
          Browse upcoming live events, filter by category or price, and book seats instantly.
        </p>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="search-name"
              className="block text-xs font-medium text-slate-700"
            >
              Event Name
            </label>
            <input
              id="search-name"
              type="text"
              value={filters.name}
              onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
              placeholder="Search by name"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="search-venue"
              className="block text-xs font-medium text-slate-700"
            >
              Venue
            </label>
            <input
              id="search-venue"
              type="text"
              value={filters.venue}
              onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
              placeholder="Any venue"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="search-category"
              className="block text-xs font-medium text-slate-700"
            >
              Category
            </label>
            <input
              id="search-category"
              type="text"
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              placeholder="e.g. Music, Tech"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="search-min-price"
                className="block text-xs font-medium text-slate-700"
              >
                Min Price
              </label>
              <input
                id="search-min-price"
                type="number"
                min="0"
                value={filters.minPrice}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label
                htmlFor="search-max-price"
                className="block text-xs font-medium text-slate-700"
              >
                Max Price
              </label>
              <input
                id="search-max-price"
                type="number"
                min="0"
                value={filters.maxPrice}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="search-start-date"
              className="block text-xs font-medium text-slate-700"
            >
              Start Date
            </label>
            <input
              id="search-start-date"
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="search-end-date"
              className="block text-xs font-medium text-slate-700"
            >
              End Date
            </label>
            <input
              id="search-end-date"
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      {bookingError && <ErrorAlert message={bookingError} />}
      {bookingSuccess && <SuccessAlert message={bookingSuccess} />}

      {loading ? (
        <LoadingSpinner label="Loading upcoming events..." />
      ) : error ? (
        <ErrorAlert message={error} />
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No upcoming events match your criteria.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isAuthenticated={isAuthenticated}
                isBookingPending={pendingEventId === event.id}
                onBook={handleBook}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-slate-600">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

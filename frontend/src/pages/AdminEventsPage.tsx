import { FormEvent, useCallback, useEffect, useState } from 'react';
import { eventsApi, EventSearchParams } from '../api/endpoints';
import {
  ErrorAlert,
  LoadingSpinner,
  SuccessAlert,
} from '../components/StatusFeedback';
import { useAuth } from '../context/AuthContext';
import { EventItem, PaginationMeta } from '../types/api';

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  availableSeats: string;
}

const EMPTY_FORM: EventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: '',
  availableSeats: '',
};

function validateEventForm(form: EventFormState): string | null {
  if (form.eventCode.trim().length < 2) {
    return 'Event code must be at least 2 characters.';
  }
  if (form.name.trim().length < 2) {
    return 'Event name must be at least 2 characters.';
  }
  if (form.venue.trim().length < 2) {
    return 'Venue must be at least 2 characters.';
  }
  if (form.category.trim().length < 2) {
    return 'Category must be at least 2 characters.';
  }
  const parsedDate = new Date(form.dateTime);
  if (!form.dateTime || Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
    return 'Event date & time must be in the future.';
  }
  const price = Number(form.ticketPrice);
  if (form.ticketPrice.trim() === '' || !Number.isFinite(price) || price < 0) {
    return 'Ticket price must be a non-negative number.';
  }
  const seats = Number(form.availableSeats);
  if (
    form.availableSeats.trim() === '' ||
    !Number.isInteger(seats) ||
    seats < 0
  ) {
    return 'Available seats must be a non-negative integer.';
  }
  return null;
}

function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function AdminEventsPage() {
  const { token } = useAuth();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState(1);
  const [filterInputs, setFilterInputs] = useState({
    name: '',
    venue: '',
    category: '',
    startDate: '',
    endDate: '',
  });
  const [activeSearch, setActiveSearch] = useState<EventSearchParams | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [createForm, setCreateForm] = useState<EventFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EventFormState>(EMPTY_FORM);
  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({});

  const loadEvents = useCallback(
    async (
      targetPage: number,
      searchParams: EventSearchParams | null,
      isCancelled?: () => boolean,
    ) => {
      setLoading(true);
      setLoadError(null);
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
        setLoadError(err instanceof Error ? err.message : 'Failed to load events.');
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
    void loadEvents(page, activeSearch, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadEvents, page, activeSearch]);

  const handleFilterSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextSearch: EventSearchParams = {};
    if (filterInputs.name.trim()) nextSearch.name = filterInputs.name.trim();
    if (filterInputs.venue.trim()) nextSearch.venue = filterInputs.venue.trim();
    if (filterInputs.category.trim()) nextSearch.category = filterInputs.category.trim();
    if (filterInputs.startDate.trim()) nextSearch.startDate = filterInputs.startDate.trim();
    if (filterInputs.endDate.trim()) nextSearch.endDate = filterInputs.endDate.trim();

    setPage(1);
    setActiveSearch(Object.keys(nextSearch).length > 0 ? nextSearch : null);
  };

  const handleResetFilters = () => {
    setFilterInputs({
      name: '',
      venue: '',
      category: '',
      startDate: '',
      endDate: '',
    });
    setPage(1);
    setActiveSearch(null);
  };

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || creating) return;

    setFormError(null);
    setActionSuccess(null);

    const validationError = validateEventForm(createForm);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setCreating(true);
    try {
      const res = await eventsApi.create(
        {
          eventCode: createForm.eventCode.trim(),
          name: createForm.name.trim(),
          venue: createForm.venue.trim(),
          category: createForm.category.trim(),
          dateTime: new Date(createForm.dateTime).toISOString(),
          ticketPrice: Number(createForm.ticketPrice),
          availableSeats: Number(createForm.availableSeats),
        },
        token,
      );
      setEvents((prev) => [...prev, res.event]);
      setCreateForm(EMPTY_FORM);
      setActionSuccess(`Created event ${res.event.name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create event.');
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (ev: EventItem) => {
    setFormError(null);
    setActionSuccess(null);
    setEditingId(ev.id);
    setEditForm({
      eventCode: ev.eventCode,
      name: ev.name,
      venue: ev.venue,
      category: ev.category,
      dateTime: toDatetimeLocalValue(ev.dateTime),
      ticketPrice: String(ev.ticketPrice),
      availableSeats: String(ev.availableSeats),
    });
  };

  const handleEditSubmit = async (e: FormEvent<HTMLFormElement>, eventId: string) => {
    e.preventDefault();
    if (!token) return;

    setFormError(null);
    setActionSuccess(null);

    const validationError = validateEventForm(editForm);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    try {
      const res = await eventsApi.update(
        eventId,
        {
          eventCode: editForm.eventCode.trim(),
          name: editForm.name.trim(),
          venue: editForm.venue.trim(),
          category: editForm.category.trim(),
          dateTime: new Date(editForm.dateTime).toISOString(),
          ticketPrice: Number(editForm.ticketPrice),
          availableSeats: Number(editForm.availableSeats),
        },
        token,
      );
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? res.event : ev)));
      setEditingId(null);
      setActionSuccess(`Updated event ${res.event.name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update event.');
    }
  };

  const handleAddSeatsSubmit = async (
    e: FormEvent<HTMLFormElement>,
    eventId: string,
  ) => {
    e.preventDefault();
    if (!token) return;

    setFormError(null);
    setActionSuccess(null);

    const rawSeats = (seatInputs[eventId] ?? '').trim();
    const seats = Number(rawSeats);
    if (!rawSeats || !Number.isInteger(seats) || seats < 1) {
      setFormError('Seats to add must be a positive integer.');
      return;
    }

    try {
      const res = await eventsApi.addSeats(eventId, seats, token);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? res.event : ev)));
      setSeatInputs((prev) => ({ ...prev, [eventId]: '' }));
      setActionSuccess(`Added ${seats} seats to ${res.event.name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add seats.');
    }
  };

  const handleDelete = async (eventId: string) => {
    if (!token) return;
    setFormError(null);
    setActionSuccess(null);

    try {
      await eventsApi.remove(eventId, token);
      if (events.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
        setPagination((prev) => ({
          ...prev,
          total: Math.max(0, prev.total - 1),
        }));
      }
      setActionSuccess('Event deleted successfully.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete event.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manage Events (Admin)</h1>
        <p className="text-sm text-slate-600">
          Create, update, delete events, and manage seat inventory.
        </p>
      </div>

      {formError && <ErrorAlert message={formError} />}
      {actionSuccess && <SuccessAlert message={actionSuccess} />}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Create New Event</h2>
        <form
          onSubmit={handleCreateSubmit}
          noValidate
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label
              htmlFor="create-event-code"
              className="block text-xs font-medium text-slate-700"
            >
              Event Code
            </label>
            <input
              id="create-event-code"
              type="text"
              value={createForm.eventCode}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, eventCode: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-name"
              className="block text-xs font-medium text-slate-700"
            >
              Event Name
            </label>
            <input
              id="create-event-name"
              type="text"
              value={createForm.name}
              onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-venue"
              className="block text-xs font-medium text-slate-700"
            >
              Venue
            </label>
            <input
              id="create-event-venue"
              type="text"
              value={createForm.venue}
              onChange={(e) => setCreateForm((f) => ({ ...f, venue: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-category"
              className="block text-xs font-medium text-slate-700"
            >
              Category
            </label>
            <input
              id="create-event-category"
              type="text"
              value={createForm.category}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, category: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-datetime"
              className="block text-xs font-medium text-slate-700"
            >
              Date &amp; Time
            </label>
            <input
              id="create-event-datetime"
              type="datetime-local"
              value={createForm.dateTime}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, dateTime: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-price"
              className="block text-xs font-medium text-slate-700"
            >
              Ticket Price
            </label>
            <input
              id="create-event-price"
              type="text"
              inputMode="decimal"
              value={createForm.ticketPrice}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, ticketPrice: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="create-event-seats"
              className="block text-xs font-medium text-slate-700"
            >
              Available Seats
            </label>
            <input
              id="create-event-seats"
              type="text"
              inputMode="numeric"
              value={createForm.availableSeats}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, availableSeats: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-slate-900">Existing Upcoming Events</h2>
          {pagination.total > 0 && (
            <span className="text-xs text-slate-500">
              {pagination.total} total upcoming {pagination.total === 1 ? 'event' : 'events'}
            </span>
          )}
        </div>

        <form
          onSubmit={handleFilterSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label
                htmlFor="admin-filter-title"
                className="block text-xs font-medium text-slate-700"
              >
                Filter Title
              </label>
              <input
                id="admin-filter-title"
                type="text"
                value={filterInputs.name}
                onChange={(e) =>
                  setFilterInputs((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="Search by name"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-filter-location"
                className="block text-xs font-medium text-slate-700"
              >
                Filter Location
              </label>
              <input
                id="admin-filter-location"
                type="text"
                value={filterInputs.venue}
                onChange={(e) =>
                  setFilterInputs((f) => ({ ...f, venue: e.target.value }))
                }
                placeholder="Any venue"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-filter-topic"
                className="block text-xs font-medium text-slate-700"
              >
                Filter Topic
              </label>
              <input
                id="admin-filter-topic"
                type="text"
                value={filterInputs.category}
                onChange={(e) =>
                  setFilterInputs((f) => ({ ...f, category: e.target.value }))
                }
                placeholder="Any category"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-filter-start"
                className="block text-xs font-medium text-slate-700"
              >
                From Date
              </label>
              <input
                id="admin-filter-start"
                type="date"
                value={filterInputs.startDate}
                onChange={(e) =>
                  setFilterInputs((f) => ({ ...f, startDate: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-filter-end"
                className="block text-xs font-medium text-slate-700"
              >
                To Date
              </label>
              <input
                id="admin-filter-end"
                type="date"
                value={filterInputs.endDate}
                onChange={(e) =>
                  setFilterInputs((f) => ({ ...f, endDate: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Search
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Reset
              </button>
            </div>
          </div>
        </form>

        {loading ? (
          <LoadingSpinner label="Loading events..." />
        ) : loadError ? (
          <ErrorAlert message={loadError} />
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
            No upcoming events found.
          </div>
        ) : (
          <div className="space-y-4">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <span className="text-xs font-mono text-slate-500">
                      {ev.eventCode}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">{ev.name}</h3>
                    <p className="text-sm text-slate-600">
                      {ev.venue} · {ev.category} · ${ev.ticketPrice.toFixed(2)} ·{' '}
                      <strong>{ev.availableSeats}</strong> seats available
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditing(ev)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ev.id)}
                      className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleAddSeatsSubmit(e, ev.id)}
                  noValidate
                  className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3"
                >
                  <div>
                    <label
                      htmlFor={`add-seats-${ev.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Seats to Add
                    </label>
                    <input
                      id={`add-seats-${ev.id}`}
                      type="text"
                      inputMode="numeric"
                      value={seatInputs[ev.id] ?? ''}
                      onChange={(e) =>
                        setSeatInputs((prev) => ({
                          ...prev,
                          [ev.id]: e.target.value,
                        }))
                      }
                      className="mt-1 w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Add Seats
                  </button>
                </form>

                {editingId === ev.id && (
                  <form
                    onSubmit={(e) => void handleEditSubmit(e, ev.id)}
                    noValidate
                    className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    <div>
                      <label
                        htmlFor={`edit-code-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Event Code
                      </label>
                      <input
                        id={`edit-code-${ev.id}`}
                        type="text"
                        value={editForm.eventCode}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, eventCode: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-name-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Event Name
                      </label>
                      <input
                        id={`edit-name-${ev.id}`}
                        type="text"
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, name: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-venue-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Venue
                      </label>
                      <input
                        id={`edit-venue-${ev.id}`}
                        type="text"
                        value={editForm.venue}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, venue: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-category-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Category
                      </label>
                      <input
                        id={`edit-category-${ev.id}`}
                        type="text"
                        value={editForm.category}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, category: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-datetime-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Date &amp; Time
                      </label>
                      <input
                        id={`edit-datetime-${ev.id}`}
                        type="datetime-local"
                        value={editForm.dateTime}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, dateTime: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-price-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Ticket Price
                      </label>
                      <input
                        id={`edit-price-${ev.id}`}
                        type="text"
                        inputMode="decimal"
                        value={editForm.ticketPrice}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, ticketPrice: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-seats-${ev.id}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        Edit Available Seats
                      </label>
                      <input
                        id={`edit-seats-${ev.id}`}
                        type="text"
                        inputMode="numeric"
                        value={editForm.availableSeats}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            availableSeats: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex items-end gap-2 sm:col-span-2">
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </article>
            ))}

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
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

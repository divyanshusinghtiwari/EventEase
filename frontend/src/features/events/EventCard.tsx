import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/StatusFeedback';
import { EventItem } from '../../types/api';

interface EventCardProps {
  event: EventItem;
  isAuthenticated: boolean;
  isBookingPending: boolean;
  onBook: (eventId: string, tickets: number) => Promise<void>;
}

export function EventCard({
  event,
  isAuthenticated,
  isBookingPending,
  onBook,
}: EventCardProps) {
  const [ticketInput, setTicketInput] = useState('1');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isPast = new Date(event.dateTime).getTime() <= Date.now();
  const isSoldOut = event.availableSeats <= 0;
  const isBookable = !isPast && !isSoldOut;

  const formattedDate = new Date(event.dateTime).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleBookSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    if (!isBookable || isBookingPending) {
      return;
    }

    const trimmed = ticketInput.trim();
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isInteger(parsed) || parsed < 1) {
      setValidationError('Please enter a positive whole number of tickets.');
      return;
    }

    await onBook(event.id, parsed);
  };

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            {event.category}
          </span>
          <span className="text-xs font-mono text-slate-500">{event.eventCode}</span>
        </div>

        <h2 className="mt-3 text-lg font-bold text-slate-900">{event.name}</h2>

        <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
          <div className="flex justify-between gap-2">
            <dt className="font-medium text-slate-500">Venue:</dt>
            <dd className="text-right text-slate-800">{event.venue}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-medium text-slate-500">Date &amp; Time:</dt>
            <dd className="text-right text-slate-800">{formattedDate}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-medium text-slate-500">Ticket Price:</dt>
            <dd className="font-semibold text-slate-900">
              ${event.ticketPrice.toFixed(2)}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="font-medium text-slate-500">Available Seats:</dt>
            <dd
              className={`font-semibold ${
                isSoldOut ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {event.availableSeats}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        {!isBookable ? (
          <button
            type="button"
            disabled
            className="w-full cursor-not-allowed rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-500"
          >
            {isPast ? 'Event Ended — Booking Closed' : 'Sold Out — Book Unavailable'}
          </button>
        ) : !isAuthenticated ? (
          <Link
            to="/login"
            className="block w-full rounded-lg border border-indigo-600 px-4 py-2 text-center text-sm font-semibold text-indigo-600 hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Sign in to Book
          </Link>
        ) : (
          <form onSubmit={handleBookSubmit} noValidate className="space-y-3">
            {validationError && <ErrorAlert message={validationError} />}
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label
                  htmlFor={`tickets-${event.id}`}
                  className="block text-xs font-medium text-slate-700"
                >
                  Tickets
                </label>
                <input
                  id={`tickets-${event.id}`}
                  type="text"
                  inputMode="numeric"
                  value={ticketInput}
                  onChange={(e) => setTicketInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={isBookingPending}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {isBookingPending ? 'Booking...' : 'Book Tickets'}
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}

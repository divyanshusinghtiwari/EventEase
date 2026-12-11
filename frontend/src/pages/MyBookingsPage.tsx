import { useCallback, useEffect, useState } from 'react';
import { bookingsApi } from '../api/endpoints';
import {
  ErrorAlert,
  LoadingSpinner,
  SuccessAlert,
} from '../components/StatusFeedback';
import { useAuth } from '../context/AuthContext';
import { BookingItem } from '../types/api';

export function MyBookingsPage() {
  const { token } = useAuth();

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await bookingsApi.getMine(token);
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async (bookingId: string) => {
    if (!token || cancellingId) {
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setCancellingId(bookingId);

    try {
      const res = await bookingsApi.cancel(bookingId, token);
      setBookings((prev) =>
        prev.map((item) =>
          item.id === bookingId ? { ...item, status: res.booking.status } : item,
        ),
      );
      setConfirmingId(null);
      setActionSuccess('Booking cancelled and seats restored.');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to cancel booking.',
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Bookings</h1>
        <p className="text-sm text-slate-600">
          View your ticket reservations, price snapshots, and manage cancellations.
        </p>
      </div>

      {actionError && <ErrorAlert message={actionError} />}
      {actionSuccess && <SuccessAlert message={actionSuccess} />}

      {loading ? (
        <LoadingSpinner label="Loading your bookings..." />
      ) : error ? (
        <ErrorAlert message={error} />
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          You have not booked any tickets yet.
        </div>
      ) : (
        <ul className="space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === 'confirmed';
            const isConfirming = confirmingId === booking.id;
            const isCancelling = cancellingId === booking.id;

            return (
              <li
                key={booking.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">
                        {booking.event?.name || 'Event'}
                      </h2>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          isConfirmed
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>
                    {booking.event && (
                      <p className="text-sm text-slate-600">
                        {booking.event.venue} · {booking.event.category} ·{' '}
                        {new Date(booking.event.dateTime).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    )}
                    <p className="text-sm text-slate-700">
                      Tickets: <strong>{booking.tickets}</strong> · Unit Price:{' '}
                      <strong>${booking.unitPriceSnapshot.toFixed(2)}</strong> · Total:{' '}
                      <strong>${booking.totalPrice.toFixed(2)}</strong>
                    </p>
                  </div>

                  {isConfirmed && (
                    <div className="flex flex-wrap items-center gap-2">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => void handleConfirmCancel(booking.id)}
                            className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-red-500"
                          >
                            {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                          </button>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => setConfirmingId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Keep Booking
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setConfirmingId(booking.id);
                          }}
                          className="rounded-lg border border-red-300 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
                        >
                          Cancel Booking
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

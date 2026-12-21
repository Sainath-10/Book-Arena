import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Ticket,
  XCircle,
} from 'lucide-react';
import { bookingApi } from '../../api/index.js';
import BackButton from '../../components/ui/BackButton.jsx';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { DISCOVERY_SORT_DEFAULT, discoveryPath } from '../../utils/location.js';
import { SPORT_LABELS } from '../../utils/constants.js';
import { formatDateTime, formatDuration, formatMoney } from '../../utils/format.js';

function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export default function BookingResult() {
  const { id } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadBooking() {
    setLoading(true);
    setError('');
    try {
      const response = await bookingApi.get(id);
      setBooking(response.data.booking);
    } catch (requestError) {
      setError(requestError.message || 'Could not load this booking.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBooking();
  }, [id]);

  if (loading) {
    return (
      <div className="container-page py-16">
        <PageLoader label="Loading your booking…" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="container-page py-16">
        <ErrorState message={error} onRetry={loadBooking} />
      </div>
    );
  }

  const confirmed = booking.status === 'confirmed';
  const facility = booking.facility;
  const address = facility?.address
    ? [facility.address.line1, facility.address.area, facility.address.city]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <div className="container-page max-w-2xl py-12 sm:py-16">
      <BackButton fallback="/dashboard/bookings" label="Back to my bookings" />
      <div className="card overflow-hidden">
        <div className="p-7 text-center sm:p-10">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${
              confirmed ? 'bg-lime text-[#0B0D0C]' : 'bg-error/10 text-error'
            }`}
          >
            {confirmed ? <CheckCircle2 className="h-8 w-8" /> : <XCircle className="h-8 w-8" />}
          </div>

          <h1 className="mt-5 text-3xl font-semibold tracking-tight">
            {confirmed
              ? 'Your booking is confirmed!'
              : booking.status === 'cancelled'
                ? 'This booking was cancelled'
                : booking.status === 'expired'
                  ? 'The slot hold expired'
                  : 'This booking is not confirmed'}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink-soft">
            {confirmed
              ? 'Your court is reserved. Show your booking reference at the venue when you arrive.'
              : 'Nothing was charged. Pick another slot to book your game.'}
          </p>

          <div className="mt-6 flex justify-center">
            <StatusBadge status={booking.status} />
          </div>

          <div className="mt-7 rounded-2xl border border-line bg-canvas p-5 text-left">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  Booking reference
                </p>
                <p className="mt-1 font-mono text-lg font-semibold">{booking.bookingCode}</p>
              </div>
              <p className="text-lg font-semibold">{formatMoney(booking.pricePaise)}</p>
            </div>

            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <p className="flex items-center gap-2 text-ink-soft">
                <CalendarDays className="h-4 w-4 shrink-0" /> {formatDateTime(booking.startAt)}
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <Clock className="h-4 w-4 shrink-0" />
                {formatTime(booking.startAt)} – {formatTime(booking.endAt)}
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <MapPin className="h-4 w-4 shrink-0" /> {booking.facilityName} · {booking.courtName}
              </p>
              <p className="flex items-center gap-2 text-ink-soft">
                <Ticket className="h-4 w-4 shrink-0" />
                {SPORT_LABELS[booking.sport] || booking.sport} · {formatDuration(booking.durationMinutes)}
              </p>
            </div>

            {address ? (
              <p className="mt-3 text-xs leading-5 text-ink-soft">{address}</p>
            ) : null}

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-xs leading-5 text-ink-soft">
              <Ticket className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong className="font-semibold text-ink">Booking total: {formatMoney(booking.pricePaise)}.</strong>{' '}
                Pay at the venue. No online payment was collected.
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/dashboard/bookings" className="btn-primary">
              View my bookings
            </Link>
            <Link
              to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
              className="btn-secondary"
            >
              Explore more facilities
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

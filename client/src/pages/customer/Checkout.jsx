import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { bookingApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { DISCOVERY_SORT_DEFAULT, discoveryPath } from '../../utils/location.js';
import {
  BOOKING_HOLD_MINUTES,
  CANCELLATION_POLICY,
  SPORT_LABELS,
} from '../../utils/constants.js';
import {
  countdownLabel,
  formatDateTime,
  formatDuration,
  formatMoney,
  getApiErrorMessage,
} from '../../utils/format.js';

function formatTime(value) {
  return new Date(value).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function formatDay(value) {
  return new Date(value).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export default function Checkout() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [countdown, setCountdown] = useState('');

  async function loadBooking() {
    setLoading(true);
    setError('');
    try {
      const response = await bookingApi.get(bookingId);
      setBooking(response.data.booking);
    } catch (requestError) {
      setError(requestError.message || 'Could not load this booking.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBooking();
  }, [bookingId]);

  useEffect(() => {
    if (!booking?.expiresAt || booking.status !== 'pending') return undefined;
    const update = () => setCountdown(countdownLabel(booking.expiresAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [booking?.expiresAt, booking?.status]);

  async function handleConfirm() {
    setConfirming(true);
    try {
      await bookingApi.confirm(booking._id);
      toast('Booking confirmed. See you on the court!');
      navigate(`/bookings/${booking._id}/result?status=confirmed`, { replace: true });
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
      await loadBooking();
    } finally {
      setConfirming(false);
    }
  }

  if (loading) {
    return (
      <div className="container-page py-16">
        <PageLoader label="Preparing your booking…" />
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

  if (booking.status !== 'pending') {
    return (
      <div className="container-page max-w-2xl py-16">
        <div className="card p-8 text-center">
          <StatusBadge status={booking.status} />
          <h1 className="mt-4 text-2xl font-semibold">
            {booking.status === 'confirmed'
              ? 'This booking is already confirmed'
              : 'This booking is no longer awaiting confirmation'}
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Open the booking to see its details or pick another slot.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to={`/dashboard/bookings/${booking._id}`} className="btn-primary">
              View booking
            </Link>
            <Link
              to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
              className="btn-secondary"
            >
              Explore more courts
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const expired = booking.expiresAt && new Date(booking.expiresAt) <= new Date();
  const court = booking.court;
  const slotDuration = court?.slotDurationMinutes || 60;
  const slotCount = Math.max(1, Math.round(booking.durationMinutes / slotDuration));
  const facility = booking.facility;
  const address = facility?.address
    ? [facility.address.line1, facility.address.area, facility.address.city]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <div className="container-page max-w-5xl py-8 sm:py-10">
      <BackButton fallback="/facilities" label="Back" />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Review</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Confirm your game</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Check the details below. Your slot is reserved for{' '}
            {BOOKING_HOLD_MINUTES} minutes while you review it.
          </p>
        </div>
        {!expired ? (
          <div className="flex items-center gap-2 rounded-full border border-warning/20 bg-warning/10 px-4 py-2 text-sm font-semibold text-warning">
            <Timer className="h-4 w-4" /> Slot reserved for{' '}
            {countdown || `${String(BOOKING_HOLD_MINUTES).padStart(2, '0')}:00`}
          </div>
        ) : (
          <div className="rounded-full border border-error/20 bg-error/10 px-4 py-2 text-sm font-semibold text-error">
            Hold expired
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <div className="card overflow-hidden">
            <div className="border-b border-line p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Your booking</p>
                  <h2 className="mt-1 text-xl font-semibold">{booking.facilityName}</h2>
                  <p className="mt-1 text-sm text-ink-soft">
                    {booking.courtName} · {SPORT_LABELS[booking.sport] || booking.sport}
                  </p>
                </div>
                <StatusBadge status={booking.status} />
              </div>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <div className="flex gap-3">
                <CalendarDays className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Date</p>
                  <p className="mt-1 text-sm font-semibold">{formatDay(booking.startAt)}</p>
                  <p className="mt-1 text-xs text-ink-soft">{formatDateTime(booking.startAt)}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <Clock className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Time</p>
                  <p className="mt-1 text-sm font-semibold">
                    {formatTime(booking.startAt)} – {formatTime(booking.endAt)}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {slotCount} {slotCount === 1 ? 'slot' : 'slots'} · {formatDuration(booking.durationMinutes)}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div className="min-w-0">
                  <p className="text-xs text-ink-soft">Facility location</p>
                  <p className="mt-1 text-sm font-semibold">{booking.facilityName}</p>
                  <p className="mt-1 text-xs leading-5 text-ink-soft">
                    {address || 'Address shared with your booking confirmation.'}
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Booking reference</p>
                  <p className="mt-1 font-mono text-sm font-semibold">{booking.bookingCode}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <h3 className="text-lg font-semibold">Booking total</h3>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-ink-soft">
                <span>Slot price</span>
                <span>{formatMoney(court?.pricePerSlotPaise || booking.pricePaise / slotCount)}</span>
              </div>
              <div className="flex justify-between text-ink-soft">
                <span>Slots</span>
                <span>{slotCount}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
                <span>Booking total</span>
                <span>{formatMoney(booking.pricePaise)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold">
                <span>Customer pays</span>
                <span>{formatMoney(booking.pricePaise)}</span>
              </div>
              <div className="flex justify-between text-xs text-ink-soft">
                <span>Payment arrangement</span>
                <span className="font-semibold">Not collected online</span>
              </div>
              <p className="text-xs leading-5 text-ink-soft">
                Book Arena&apos;s 4% platform commission is deducted from the host&apos;s share, so it
                is not added to your total.
              </p>
            </div>
            <p className="mt-3 text-xs leading-5 text-ink-soft">
              No payment is taken on Book Arena for this booking. Pay the venue directly if they ask
              for it. The price above is your booking total, not an amount already paid.
            </p>
          </div>

          <div className="card p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <ShieldCheck className="h-5 w-5 text-success" /> Cancellation policy
            </h3>
            <p className="mt-2 text-sm leading-6 text-ink-soft">{CANCELLATION_POLICY}</p>
          </div>
        </div>

        <aside>
          <div className="card sticky top-24 p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Booking total</p>
            <p className="mt-2 text-4xl font-semibold tracking-tight">{formatMoney(booking.pricePaise)}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-soft">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" /> No online payment required
            </p>

            <Button
              type="button"
              variant="accent"
              className="mt-5 w-full"
              onClick={handleConfirm}
              disabled={confirming || expired}
              loading={confirming}
            >
              {expired ? 'Hold expired' : 'Confirm Booking'}
            </Button>

            {expired ? (
              <Link
                to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
                className="btn-secondary mt-2 w-full"
              >
                Pick another slot
              </Link>
            ) : null}

            <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs text-ink-soft">
              <p className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5" /> {booking.facilityName} · {booking.courtName}
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" /> {formatTime(booking.startAt)} – {formatTime(booking.endAt)}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

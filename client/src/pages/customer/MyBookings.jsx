import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  MapPin,
  MessageSquare,
  Ticket,
  XCircle,
} from 'lucide-react';
import { bookingApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { EmptyState, ErrorState, Skeleton, StatusBadge } from '../../components/ui/Feedback.jsx';
import { DISCOVERY_SORT_DEFAULT, discoveryPath } from '../../utils/location.js';
import { CANCELLATION_POLICY, SPORT_LABELS } from '../../utils/constants.js';
import {
  formatDateTime,
  formatMoney,
  getApiErrorMessage,
} from '../../utils/format.js';

const tabs = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function MyBookings() {
  const { toast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upcoming');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  async function loadBookings() {
    setLoading(true);
    setError('');
    try {
      const response = await bookingApi.listMine({ limit: 50 });
      setBookings(response.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load your bookings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  const filtered = useMemo(() => {
    const now = new Date();
    return bookings.filter((booking) => {
      const start = new Date(booking.startAt);
      const end = new Date(booking.endAt);
      if (tab === 'upcoming') {
        return ['pending', 'confirmed'].includes(booking.status) && start >= now;
      }
      if (tab === 'past') {
        return booking.status === 'confirmed' && end < now;
      }
      return ['cancelled', 'expired'].includes(booking.status);
    });
  }, [bookings, tab]);

  async function confirmCancellation() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await bookingApi.cancel(cancelTarget._id, { reason: 'Customer cancelled from dashboard' });
      toast('Booking cancelled. Any eligible refund has been initiated.');
      setCancelTarget(null);
      await loadBookings();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div>
      <BackButton fallback="/facilities" label="Back" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Your account</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">My bookings</h1>
          <p className="mt-2 text-sm text-ink-soft">Track upcoming games, past games and cancellations.</p>
        </div>
        <Link
          to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
          className="btn-primary"
        >
          Book another court
        </Link>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto">
        {tabs.map((item) => {
          const count = bookings.filter((booking) => {
            const now = new Date();
            if (item.key === 'upcoming') {
              return ['pending', 'confirmed'].includes(booking.status) && new Date(booking.startAt) >= now;
            }
            if (item.key === 'past') {
              return booking.status === 'confirmed' && new Date(booking.endAt) < now;
            }
            return ['cancelled', 'expired'].includes(booking.status);
          }).length;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === item.key
                  ? 'bg-ink text-canvas'
                  : 'border border-line bg-surface text-ink-soft hover:border-ink/20 hover:text-ink'
              }`}
            >
              {item.label} <span className="ml-1 opacity-60">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="card p-5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="mt-3 h-3 w-1/2" />
                <Skeleton className="mt-4 h-8 w-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={loadBookings} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title={tab === 'upcoming' ? 'No upcoming games' : tab === 'past' ? 'No past games yet' : 'No cancelled bookings'}
            description={
              tab === 'upcoming'
                ? 'Find a court and lock in your next slot. Your confirmed bookings will appear here.'
                : 'Once you complete or cancel a booking, it will show up in this tab.'
            }
            action={
              <Link
                to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
                className="btn-primary"
              >
                Find a court
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((booking) => (
              <div key={booking._id} className="card p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{booking.facilityName}</h2>
                      <StatusBadge status={booking.status} />
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {booking.courtName} · {SPORT_LABELS[booking.sport] || booking.sport}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-soft">
                      <span className="flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(booking.startAt)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" /> {booking.durationMinutes} min
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" /> {booking.bookingCode}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                    <p className="text-lg font-semibold">{formatMoney(booking.pricePaise)}</p>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/dashboard/bookings/${booking._id}`} className="btn-secondary px-3 py-2 text-xs">
                        View details
                      </Link>
                      {booking.canCancel ? (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => setCancelTarget(booking)}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </Button>
                      ) : null}
                      {booking.canReview ? (
                        <Link to={`/dashboard/bookings/${booking._id}`} className="btn-accent px-3 py-2 text-xs">
                          <MessageSquare className="h-3.5 w-3.5" /> Review
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this booking?"
        description={
          cancelTarget
            ? `${cancelTarget.facilityName} · ${formatDateTime(cancelTarget.startAt)}`
            : ''
        }
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCancelTarget(null)}>
              Keep booking
            </button>
            <Button type="button" variant="danger" loading={cancelling} onClick={confirmCancellation}>
              Cancel booking
            </Button>
          </>
        }
      >
        <div className="rounded-2xl border border-line bg-canvas p-4 text-sm leading-6 text-ink-soft">
          <p>{CANCELLATION_POLICY}</p>
          <p className="mt-2 font-medium text-ink">
            The final refund amount is confirmed once you cancel.
          </p>
        </div>
      </Modal>
    </div>
  );
}

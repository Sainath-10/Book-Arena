import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  CreditCard,
  MapPin,
  MessageSquare,
  Star,
  XCircle,
} from 'lucide-react';
import { bookingApi, reviewApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Rating from '../../components/ui/Rating.jsx';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { DISCOVERY_SORT_DEFAULT, discoveryPath } from '../../utils/location.js';
import { CANCELLATION_POLICY, SPORT_LABELS } from '../../utils/constants.js';
import {
  formatDateTime,
  formatDuration,
  formatMoney,
  getApiErrorMessage,
} from '../../utils/format.js';

export default function BookingDetail() {
  const { id } = useParams();
  const { toast } = useToast();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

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

  async function handleCancel() {
    setCancelling(true);
    try {
      await bookingApi.cancel(id, { reason: 'Customer cancelled from booking detail' });
      toast('Booking cancelled.');
      setCancelOpen(false);
      await loadBooking();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setCancelling(false);
    }
  }

  async function handleReview(event) {
    event.preventDefault();
    setReviewing(true);
    try {
      await reviewApi.create({ bookingId: id, rating, comment });
      toast('Review published. Thank you!');
      await loadBooking();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setReviewing(false);
    }
  }

  if (loading) {
    return (
      <div className="container-page py-16">
        <PageLoader label="Loading booking…" />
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

  return (
    <div className="mx-auto max-w-5xl">
      <BackButton fallback="/dashboard/bookings" label="Back to my bookings" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow">Booking {booking.bookingCode}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{booking.facilityName}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {booking.courtName} · {SPORT_LABELS[booking.sport] || booking.sport}
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <div className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Game details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="flex gap-3">
                <CalendarDays className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Date & time</p>
                  <p className="mt-1 text-sm font-semibold">{formatDateTime(booking.startAt)}</p>
                  <p className="mt-1 text-xs text-ink-soft">{formatDuration(booking.durationMinutes)} slot</p>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Venue</p>
                  <p className="mt-1 text-sm font-semibold">{booking.facilityName}</p>
                  <p className="mt-1 text-xs text-ink-soft">{booking.courtName}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <Clock className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Booking code</p>
                  <p className="mt-1 font-mono text-sm font-semibold">{booking.bookingCode}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <CreditCard className="mt-0.5 h-5 w-5 text-ink-soft" />
                <div>
                  <p className="text-xs text-ink-soft">Payment arrangement</p>
                  <p className="mt-1 text-sm font-semibold">Pay at the venue</p>
                  <p className="mt-1 text-xs text-ink-soft">No online payment was collected.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Booking total</h2>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-ink-soft">
                <span>Slot price</span>
                <span>{formatMoney(booking.pricePaise)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-3 font-semibold">
                <span>Total</span>
                <span>{formatMoney(booking.pricePaise)}</span>
              </div>
              {booking.refundAmountPaise > 0 ? (
                <div className="flex justify-between text-success">
                  <span>Refund initiated</span>
                  <span>{formatMoney(booking.refundAmountPaise)}</span>
                </div>
              ) : null}
            </div>
          </div>

          {booking.hasReview && booking.review ? (
            <div className="card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <MessageSquare className="h-5 w-5" /> Your review
              </h2>
              <div className="mt-3">
                <Rating value={booking.review.rating} />
                {booking.review.comment ? (
                  <p className="mt-3 text-sm leading-6 text-ink-soft">{booking.review.comment}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {booking.canReview ? (
            <form onSubmit={handleReview} className="card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Star className="h-5 w-5 text-lime-dark" /> Review your game
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                Your booking has ended. Share how the court and venue were.
              </p>
              <div className="mt-4 flex gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    className="rounded-full p-1"
                    aria-label={`${value} star${value > 1 ? 's' : ''}`}
                  >
                    <Star
                      className={`h-7 w-7 ${
                        value <= rating ? 'fill-lime-dark text-lime-dark' : 'fill-line text-line'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={4}
                className="input mt-4"
                placeholder="Optional: tell others what stood out (10–1,000 characters)."
              />
              <Button type="submit" className="mt-3" loading={reviewing}>
                Publish review
              </Button>
            </form>
          ) : null}
        </div>

        <aside>
          <div className="card sticky top-24 p-5">
            <h3 className="text-sm font-semibold">Actions</h3>
            <div className="mt-3 flex flex-col gap-2">
              {booking.status === 'pending' ? (
                <Link to={`/checkout/${booking._id}`} className="btn-accent">Complete booking</Link>
              ) : null}
              {booking.canCancel ? (
                <Button type="button" variant="danger" onClick={() => setCancelOpen(true)}>
                  <XCircle className="h-4 w-4" /> Cancel booking
                </Button>
              ) : null}
              <Link
                to={discoveryPath(null, { sort: DISCOVERY_SORT_DEFAULT })}
                className="btn-secondary"
              >
                Book another court
              </Link>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs font-semibold">Cancellation policy</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">{CANCELLATION_POLICY}</p>
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel booking?"
        description={`${booking.facilityName} · ${formatDateTime(booking.startAt)}`}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCancelOpen(false)}>
              Keep booking
            </button>
            <Button type="button" variant="danger" loading={cancelling} onClick={handleCancel}>
              Cancel booking
            </Button>
          </>
        }
      >
        <div className="rounded-2xl border border-line bg-canvas p-4 text-sm leading-6 text-ink-soft">
          <p>{CANCELLATION_POLICY}</p>            <p className="mt-2 font-medium text-ink">
            No online payment was collected for this booking, so cancelling never charges you.
          </p>
        </div>
      </Modal>
    </div>
  );
}

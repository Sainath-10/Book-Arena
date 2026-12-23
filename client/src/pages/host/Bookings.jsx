import { useEffect, useState } from 'react';
import { CalendarDays, Phone, XCircle } from 'lucide-react';
import { hostApi, bookingApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { EmptyState, ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { CANCELLATION_POLICY, SPORT_LABELS } from '../../utils/constants.js';
import { formatDateTime, formatMoney, getApiErrorMessage } from '../../utils/format.js';

const statuses = ['', 'pending', 'confirmed', 'cancelled', 'expired'];

export default function HostBookings() {
  const { toast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  async function loadBookings() {
    setLoading(true);
    setError('');
    try {
      const response = await hostApi.listBookings({ status, limit: 50 });
      setBookings(response.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load bookings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, [status]);

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await bookingApi.cancel(cancelTarget._id, { reason: 'Host cancelled booking' });
      toast('Booking cancelled and refund initiated if applicable.');
      setCancelTarget(null);
      await loadBookings();
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setCancelling(false);
    }
  }

  if (loading) return <PageLoader label="Loading bookings…" />;
  if (error) return <ErrorState message={error} onRetry={loadBookings} />;

  return (
    <div>
      <BackButton fallback="/host" label="Back" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Host console</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Bookings</h1>
          <p className="mt-2 text-sm text-ink-soft">Bookings across your facilities. Contact details are masked unless confirmed.</p>
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="input max-w-[200px]"
          aria-label="Filter bookings by status"
        >
          {statuses.map((value) => (
            <option key={value} value={value}>{value ? value : 'All statuses'}</option>
          ))}
        </select>
      </div>

      {bookings.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={CalendarDays}
            title="No bookings found"
            description="When customers book your courts, their reservations appear here."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {bookings.map((booking) => (
            <div key={booking._id} className="card p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{booking.facility?.name || booking.facilityName}</h2>
                    <StatusBadge status={booking.status} />
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {booking.court?.name || booking.courtName} · {SPORT_LABELS[booking.sport] || booking.sport}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-soft">
                    <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(booking.startAt)}</span>
                    <span className="font-mono">{booking.bookingCode}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-ink-soft">
                    <span>Customer: <strong className="text-ink">{booking.customer?.name || '—'}</strong></span>
                    <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {booking.customer?.phone || '—'}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                  <p className="text-lg font-semibold">{formatMoney(booking.pricePaise)}</p>
                  <p className="text-[11px] leading-4 text-ink-soft lg:text-right">
                    Gross {formatMoney(booking.pricePaise)}
                    <br />
                    Commission {booking.commissionPercent ?? 4}%:{' '}
                    {formatMoney(
                      booking.platformFeePaise ?? Math.round(booking.pricePaise * 0.04)
                    )}
                    <br />
                    You earn{' '}
                    {formatMoney(
                      booking.hostNetAmountPaise ??
                        booking.pricePaise - Math.round(booking.pricePaise * 0.04)
                    )}
                  </p>
                  <p className="text-[10px] text-ink-soft">Pay at venue</p>
                  {['pending', 'confirmed'].includes(booking.status) && new Date(booking.startAt) > new Date() ? (
                    <Button type="button" size="sm" variant="danger" onClick={() => setCancelTarget(booking)}>
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this booking?"
        description={cancelTarget ? `${cancelTarget.facility?.name || cancelTarget.facilityName} · ${formatDateTime(cancelTarget.startAt)}` : ''}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCancelTarget(null)}>Keep booking</button>
            <Button type="button" variant="danger" loading={cancelling} onClick={handleCancel}>Cancel booking</Button>
          </>
        }
      >
        <div className="rounded-2xl border border-line bg-canvas p-4 text-sm leading-6 text-ink-soft">
          <p>{CANCELLATION_POLICY}</p>
          <p className="mt-2 font-medium text-ink">Host cancellations are refunded in full.</p>
        </div>
      </Modal>
    </div>
  );
}

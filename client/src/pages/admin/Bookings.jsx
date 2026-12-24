import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { EmptyState, ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { SPORT_LABELS } from '../../utils/constants.js';
import { formatDateTime, formatMoney } from '../../utils/format.js';

const statuses = ['', 'pending', 'confirmed', 'cancelled', 'expired'];

export default function AdminBookings() {
  const [status, setStatus] = useState('');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadBookings() {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.listBookings({ status, limit: 50 });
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

  if (loading) return <PageLoader label="Loading bookings…" />;
  if (error) return <ErrorState message={error} onRetry={loadBookings} />;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Admin console</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Bookings</h1>
          <p className="mt-2 text-sm text-ink-soft">Read-only oversight of every booking on the platform.</p>
        </div>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="input max-w-[200px]" aria-label="Filter bookings">
          {statuses.map((value) => <option key={value} value={value}>{value || 'All statuses'}</option>)}
        </select>
      </div>

      {bookings.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={CalendarDays} title="No bookings found" description="Try a different status filter." />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {bookings.map((booking) => (
            <div key={booking._id} className="card p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono text-sm font-semibold">{booking.bookingCode}</p>
                    <StatusBadge status={booking.status} />
                  </div>
                  <p className="mt-2 text-sm font-semibold">{booking.facilityName} · {booking.courtName}</p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {booking.customer?.name || 'Customer'} · {booking.customer?.email || ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                    <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(booking.startAt)}</span>
                    <span>{SPORT_LABELS[booking.sport] || booking.sport}</span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold">{formatMoney(booking.pricePaise)}</p>
                  <p className="text-[11px] leading-4 text-ink-soft">
                    Commission {booking.commissionPercent ?? 4}%:{' '}
                    {formatMoney(
                      booking.platformFeePaise ?? Math.round(booking.pricePaise * 0.04)
                    )}{' '}
                    · Host net{' '}
                    {formatMoney(
                      booking.hostNetAmountPaise ??
                        booking.pricePaise - Math.round(booking.pricePaise * 0.04)
                    )}
                  </p>
                  <p className="text-[10px] text-ink-soft">Not collected online</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

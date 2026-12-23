import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  IndianRupee,
  Plus,
} from 'lucide-react';
import { hostApi } from '../../api/index.js';
import StatCard from '../../components/StatCard.jsx';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';

export default function HostDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const response = await hostApi.dashboard();
      setData(response.data);
    } catch (requestError) {
      setError(requestError.message || 'Could not load the host dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) return <PageLoader label="Loading host dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Your venue at a glance</h1>
          <p className="mt-2 text-sm text-ink-soft">Facilities, courts, bookings and confirmed revenue.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/host/facilities/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New facility
          </Link>
          <Link to="/host/bookings" className="btn-secondary">View bookings</Link>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Facilities" value={data.facilityCount} icon={Building2} tone="accent" />
        <StatCard label="Courts" value={data.courtCount} icon={CalendarDays} />
        <StatCard label="Upcoming bookings" value={data.upcomingBookings} icon={Clock} />
        <StatCard
          label="Confirmed revenue"
          value={formatMoney(data.confirmedRevenuePaise)}
          hint="Sum of confirmed bookings"
          icon={IndianRupee}
          tone="accent"
        />
      </div>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-5">
            <div>
              <h2 className="text-lg font-semibold">Recent bookings</h2>
              <p className="mt-1 text-xs text-ink-soft">Latest bookings across your facilities.</p>
            </div>
            <Link to="/host/bookings" className="text-sm font-semibold text-ink-soft hover:text-ink">
              View all <ArrowRight className="inline h-4 w-4" />
            </Link>
          </div>
          {data.recentBookings?.length ? (
            <div>
              {data.recentBookings.map((booking) => (
                <div key={booking._id} className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-b-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{booking.facility?.name || booking.facilityName}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {booking.customer?.name || 'Customer'} · {booking.court?.name || booking.courtName}
                    </p>
                    <p className="mt-1 text-xs text-ink-soft">{formatDateTime(booking.startAt)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold">{formatMoney(booking.pricePaise)}</p>
                    <div className="mt-1"><StatusBadge status={booking.status} /></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-10 text-center text-sm text-ink-soft">
              No bookings yet. Once customers book your courts, they appear here.
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="text-lg font-semibold">Your facilities</h2>
            <div className="mt-4 space-y-2">
              {data.facilities?.length ? (
                data.facilities.map((facility) => (
                  <div key={facility._id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{facility.name}</p>
                      <div className="mt-1"><StatusBadge status={facility.status} kind="facility" /></div>
                    </div>
                    <Link to={`/host/facilities/${facility._id}`} className="text-xs font-semibold text-ink-soft hover:text-ink">
                      Edit
                    </Link>
                  </div>
                ))
              ) : (
                <p className="text-sm text-ink-soft">Add your first facility to start receiving bookings.</p>
              )}
            </div>
            <Link to="/host/facilities" className="btn-secondary mt-4 w-full">Manage facilities</Link>
          </div>

          <div className="rounded-3xl bg-pine p-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">Quick tip</p>
            <p className="mt-2 text-sm leading-6 text-white/70">
              Keep opening hours and court durations accurate. Book Arena blocks schedule changes
              while future bookings exist to keep the slot grid reliable.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

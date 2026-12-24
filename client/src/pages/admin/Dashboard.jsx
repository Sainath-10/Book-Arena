import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  IndianRupee,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/index.js';
import StatCard from '../../components/StatCard.jsx';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';

export default function AdminDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const [dashboardResponse, pendingResponse] = await Promise.all([
        adminApi.dashboard(),
        adminApi.listFacilities({ status: 'pending', limit: 5 }),
      ]);
      setMetrics(dashboardResponse.data);
      setPending(pendingResponse.data || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load the admin dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) return <PageLoader label="Loading admin dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Admin console</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Platform overview</h1>
          <p className="mt-2 text-sm text-ink-soft">Supply quality, users and booking health in one place.</p>
        </div>
        <Link to="/admin/facilities" className="btn-primary">
          Review approvals <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Users" value={metrics.users} icon={Users} />
        <StatCard label="Hosts" value={metrics.hosts} icon={Building2} />
        <StatCard label="Facilities" value={metrics.facilities} icon={Building2} />
        <StatCard label="Pending approvals" value={metrics.pendingFacilities} icon={CheckCircle2} tone="accent" />
        <StatCard label="Bookings" value={metrics.bookings} icon={CalendarDays} />
        <StatCard label="Confirmed revenue" value={`₹${Math.round(metrics.confirmedRevenuePaise / 100).toLocaleString('en-IN')}`} icon={IndianRupee} tone="accent" />
      </div>

      <div className="mt-7 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line p-5">
            <div>
              <h2 className="text-lg font-semibold">Pending approvals</h2>
              <p className="mt-1 text-xs text-ink-soft">Oldest listings waiting for review.</p>
            </div>
            <Link to="/admin/facilities" className="text-sm font-semibold text-ink-soft hover:text-ink">
              View queue <ArrowRight className="inline h-4 w-4" />
            </Link>
          </div>
          {pending.length ? (
            <div>
              {pending.map((facility) => (
                <div key={facility._id} className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-b-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{facility.name}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {facility.host?.name || 'Host'} · {facility.address?.city || 'Hyderabad'}
                    </p>
                  </div>
                  <StatusBadge status={facility.status} kind="facility" />
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-10 text-center text-sm text-ink-soft">
              The approval queue is clear.
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <h2 className="text-lg font-semibold">Quick links</h2>
            <div className="mt-4 flex flex-col gap-2">
              <Link to="/admin/users" className="btn-secondary justify-between">Users <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/admin/bookings" className="btn-secondary justify-between">Bookings <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
          <div className="rounded-3xl bg-pine p-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">Admin note</p>
            <p className="mt-2 text-sm leading-6 text-white/70">
              Approve only listings with real photos, a complete address and at least one active
              court. Suspending a facility removes it from public discovery while keeping existing
              bookings valid.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

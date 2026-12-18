import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import ProfileCompletionBanner from '../ProfileCompletionBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { classNames, initials } from '../../utils/format.js';

const customerLinks = [
  { to: '/dashboard/profile', label: 'Profile', icon: UserRound },
  { to: '/dashboard/bookings', label: 'My bookings', icon: CalendarDays },
];

const hostLinks = [
  { to: '/dashboard/profile', label: 'Profile', icon: UserRound },
  { to: '/host', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/host/facilities', label: 'Facilities', icon: Building2 },
  { to: '/host/bookings', label: 'Bookings', icon: CalendarDays },
  { to: '/dashboard/bookings', label: 'My bookings', icon: CalendarDays },
];

const adminLinks = [
  { to: '/admin/profile', label: 'Profile', icon: UserRound },
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/facilities', label: 'Facilities', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
];

function linkClass({ isActive }) {
  return classNames(
    'group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition duration-150',
    isActive
      ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
      : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const links =
    user?.role === 'admin' ? adminLinks : user?.role === 'host' ? hostLinks : customerLinks;
  const roleLabel =
    user?.role === 'admin' ? 'Administration' : user?.role === 'host' ? 'Host console' : 'Your account';

  async function handleLogout() {
    setOpen(false);
    try {
      await logout();
    } catch {
      // The auth context clears local session state even if the request fails.
    } finally {
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-canvas pt-[84px] sm:pt-24">
      <div className="lg:flex lg:gap-5 lg:px-5">
        {/* The sidebar starts below the global navbar. On mobile it is a drawer
            that also stops below the navbar, so the navbar itself stays visible
            and the brand is never repeated inside the console. */}
        <aside
          className={classNames(
            'fixed bottom-0 left-0 z-40 flex w-72 flex-col rounded-r-2xl border-r border-white/5 bg-pine bg-[radial-gradient(120%_70%_at_0%_0%,rgba(205,245,100,0.10),transparent_55%),linear-gradient(180deg,rgba(255,255,255,0.045),rgba(255,255,255,0)_38%)] px-4 py-4 text-white shadow-2xl transition-transform duration-200 lg:sticky lg:bottom-auto lg:top-24 lg:w-64 lg:translate-x-0 lg:rounded-2xl lg:border lg:border-white/10 lg:shadow-none lg:h-[calc(100vh-7rem)]',
            open ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 px-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
              {roleLabel}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Close console menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
            <nav className="flex flex-col gap-1">
              {links.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={linkClass}
                    onClick={() => setOpen(false)}
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={classNames(
                            'absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-lime transition-opacity duration-150',
                            isActive ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <Icon
                          className={classNames(
                            'h-4 w-4 shrink-0 transition-colors duration-150',
                            isActive ? 'text-lime' : 'text-white/50 group-hover:text-white/80'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="mt-4 shrink-0 border-t border-white/10 pt-3">
            <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.06] p-1.5 pr-2 ring-1 ring-inset ring-white/5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-[#0B0D0C] ring-2 ring-pine/50">
                {initials(user?.name)}
              </span>
              <div className="min-w-0 flex-1 px-0.5">
                <p className="truncate text-sm font-semibold leading-5">{user?.name}</p>
                <p className="truncate text-[11px] capitalize leading-4 text-white/40">
                  {user?.role}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                className="focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {open ? (
          <button
            type="button"
            aria-label="Close console menu overlay"
            className="fixed inset-x-0 bottom-0 top-[84px] z-30 bg-black/50 lg:hidden"
            onClick={() => setOpen(false)}
          />
        ) : null}

        <div className="min-w-0 flex-1">
          {/* A slim, unbranded console bar only on small screens: it opens the
              sidebar and never duplicates the global navbar. */}
          <div className="sticky top-[84px] z-20 flex items-center gap-3 border-b border-line bg-canvas/95 px-4 py-2.5 backdrop-blur sm:top-24 sm:px-6 lg:hidden">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink"
              aria-label="Open console menu"
            >
              <Menu className="h-4 w-4" />
              Console
            </button>
            <p className="truncate text-xs font-medium text-ink-soft">{roleLabel}</p>
          </div>

          {/* pt-4 lines the first heading up with the sidebar's own top label,
              instead of starting a full padding step below it. */}
          <main className="mx-auto w-full max-w-7xl px-4 pb-6 pt-4 sm:px-6 lg:pb-8 lg:pl-0 lg:pr-6">
            <ProfileCompletionBanner />
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

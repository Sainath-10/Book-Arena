import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, LayoutDashboard, Menu, UserRound, X } from 'lucide-react';
import Logo from '../Logo.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import LocationMenu from '../location/LocationMenu.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { classNames, initials } from '../../utils/format.js';
import {
  applyLocationToParams,
  clearStoredLocation,
  discoveryPath,
  onLocationChange,
  readStoredLocation,
  storeLocation,
} from '../../utils/location.js';

const baseLink =
  'inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-sm font-medium text-ink-soft transition duration-150 hover:bg-surface hover:text-ink';

function navClass({ isActive }) {
  return classNames(baseLink, isActive ? 'bg-ink text-canvas hover:bg-ink hover:text-canvas' : '');
}

// Explore is the single catalogue exit in the navbar. It keeps the shared h-9
// pill height and weight so it lines up with the location and theme controls,
// and stays the outlined secondary next to the primary account avatar.
const navAction =
  'inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition duration-150';
const navActionOutline =
  'border border-line bg-surface text-ink hover:border-ink/25 hover:bg-canvas active:bg-line/50';

function actionClass({ isActive }) {
  return classNames(navAction, navActionOutline, isActive ? 'bg-canvas text-ink' : '');
}

export default function Navbar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useState(readStoredLocation);

  useEffect(() => onLocationChange(() => setLocation(readStoredLocation())), []);

  useEffect(() => {
    setLocation(readStoredLocation());
    setOpen(false);
  }, [pathname]);

  function handleLocationSelect(next) {
    if (!next) return;
    storeLocation(next);
    setLocation(next);
    // Keep whatever search and filters are active, but re-anchor them on the
    // new origin and go back to the first page.
    if (pathname === '/facilities') {
      const params = new URLSearchParams(searchParams);
      applyLocationToParams(params, next);
      params.delete('page');
      navigate(`/facilities?${params.toString()}`);
      return;
    }
    // Everywhere else the location is shared state only. Nothing navigates
    // until the visitor chooses a discovery action themselves.
  }

  function handleLocationClear() {
    clearStoredLocation();
    setLocation(null);
    // Discovery reads the coordinates from the URL, so they have to go too —
    // otherwise the results stay pinned to a location the navbar no longer shows.
    if (pathname === '/facilities') {
      const params = new URLSearchParams(searchParams);
      ['lat', 'lng', 'place', 'page'].forEach((key) => params.delete(key));
      if (params.get('sort') === 'nearest') params.delete('sort');
      const query = params.toString();
      navigate(`/facilities${query ? `?${query}` : ''}`);
    }
  }

  const profilePath = user?.role === 'admin' ? '/admin/profile' : '/dashboard/profile';

  const links = [];
  if (user?.role !== 'admin') {
    links.push({
      // One canonical discovery route with the API's real sort value.
      to: discoveryPath(location, { sort: 'recommended' }),
      label: 'Explore',
      className: actionClass,
    });
  }
  if (user?.role === 'customer') {
    // Section links share Explore's outlined pill so the right-hand cluster
    // reads as one set of controls rather than mixed text and buttons.
    links.push({ to: '/dashboard/bookings', label: 'My bookings', className: actionClass });
  }
  if (user?.role === 'host') {
    links.push({ to: '/host', label: 'Dashboard', className: actionClass });
  }
  if (user?.role === 'admin') {
    // The admin route and permissions are unchanged; only the label is shorter.
    links.push({ to: '/admin', label: 'Dashboard', className: actionClass });
  }

  const mobileLink =
    'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-ink transition hover:bg-surface';
  const showLocation = user?.role !== 'admin';
  // Authentication pages use a focused two-column layout with their own brand
  // and theme controls, so the marketplace navbar stays out of the way.
  const hideNavbar = pathname === '/login' || pathname === '/register';

  if (hideNavbar) return null;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      {/* A floating surface rather than a full-bleed bar: the page shows
          through around it, and its height never changes between routes. */}
      <div className="pointer-events-auto mx-auto w-full max-w-7xl overflow-hidden rounded-2xl border border-line/80 bg-canvas/85 shadow-soft backdrop-blur-xl">
        <div className="flex h-14 items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-4 lg:px-5">
          {/* Left: brand, then the shared location control. The divider and the
              pill are inside a min-w-0 track so a long place name truncates
              instead of pushing the logo or the navigation around. */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Logo className="shrink-0" />
            {showLocation ? (
              <div className="hidden min-w-0 items-center gap-3 sm:flex">
                <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
                <LocationMenu
                  value={location}
                  onSelect={handleLocationSelect}
                  onClear={handleLocationClear}
                  className="min-w-0"
                />
              </div>
            ) : null}
          </div>

          {/* Right: navigation, theme and account controls. */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
              {links.map((link) => (
                <NavLink key={link.to} to={link.to} className={link.className}>
                  {link.label}
                </NavLink>
              ))}
            </nav>

            <ThemeToggle />

            {user ? (
              <div className="hidden items-center gap-1.5 lg:flex">
                {/* The avatar is inset by the pill's own padding rather than
                    floating in a wider gap, so the block reads as one control. */}
                <Link
                  to={profilePath}
                  aria-label="Open your profile"
                  className="focus-ring group flex h-10 items-center gap-2 rounded-full border border-line bg-surface p-1 pr-3 text-sm font-semibold text-ink transition duration-150 hover:border-ink/20 hover:bg-canvas"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime text-[11px] font-bold text-[#0B0D0C] ring-1 ring-inset ring-pine/10">
                    {initials(user.name)}
                  </span>
                  <span className="hidden max-w-[112px] truncate leading-none xl:inline">
                    {user.name.split(' ')[0]}
                  </span>
                </Link>
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 lg:flex">
                <Link to="/login" className={classNames(navAction, navActionOutline)}>
                  Log in
                </Link>
                <Link
                  to="/register"
                  className={classNames(navAction, 'bg-lime text-[#0B0D0C] hover:bg-lime-soft')}
                >
                  Create account
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-ink/20 hover:bg-canvas lg:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {open ? (
          <div className="max-h-[calc(100vh-6.5rem)] overflow-y-auto border-t border-line px-3 pb-4 pt-3 lg:hidden">
            {showLocation ? (
              <div className="mb-3 sm:hidden">
                <p className="label">Your location</p>
                <LocationMenu
                  variant="field"
                  value={location}
                  onSelect={(next) => {
                    handleLocationSelect(next);
                    setOpen(false);
                  }}
                  onClear={handleLocationClear}
                  className="w-full"
                />
              </div>
            ) : null}

            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    classNames(mobileLink, isActive && 'bg-surface text-ink')
                  }
                  onClick={() => setOpen(false)}
                >
                  {link.label === 'Explore' ? <CalendarDays className="h-4 w-4" /> : null}
                  {link.label === 'Dashboard' ? (
                    <LayoutDashboard className="h-4 w-4" />
                  ) : null}
                  {link.label}
                </NavLink>
              ))}
              {user ? (
                <Link to={profilePath} className={mobileLink} onClick={() => setOpen(false)}>
                  <UserRound className="h-4 w-4" />
                  Profile
                </Link>
              ) : null}
            </nav>

            {!user ? (
              <div className="mt-3 grid gap-2 border-t border-line pt-3">
                <Link
                  to="/login"
                  className="btn-secondary w-full justify-center"
                  onClick={() => setOpen(false)}
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="btn-accent w-full justify-center"
                  onClick={() => setOpen(false)}
                >
                  Create account
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}

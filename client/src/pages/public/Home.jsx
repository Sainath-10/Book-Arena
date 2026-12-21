import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { facilityApi } from '../../api/index.js';
import FacilityCard from '../../components/FacilityCard.jsx';
import ImageWithFallback from '../../components/ui/ImageWithFallback.jsx';
import SportIcon from '../../components/ui/SportIcon.jsx';
import LocationMenu from '../../components/location/LocationMenu.jsx';
import SectionHeading from '../../components/ui/SectionHeading.jsx';
import { ErrorState, Skeleton } from '../../components/ui/Feedback.jsx';
import { SPORTS, SPORT_LABELS } from '../../utils/constants.js';
import {
  DISCOVERY_SORT_DEFAULT,
  clearStoredLocation,
  discoveryPath,
  onLocationChange,
  readStoredLocation,
  storeLocation,
} from '../../utils/location.js';

const categories = [
  {
    title: 'Football turfs',
    text: 'Floodlit grounds for 5s and 7s',
    sport: 'football',
    image:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Racquet clubs',
    text: 'Badminton, tennis and padel',
    sport: 'badminton',
    image:
      'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Indoor arenas',
    text: 'Year-round courts, whatever the weather',
    sport: 'basketball',
    image:
      'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Cricket venues',
    text: 'Nets, box cricket and full grounds',
    sport: 'cricket',
    image:
      'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=900&q=80',
  },
];

const popularSports = ['football', 'badminton', 'box_cricket'];

// Seven sports fit the strip on one desktop row; the full catalogue stays
// available inside Explore. The strip scrolls horizontally on narrow screens
// instead of wrapping onto a second line.
const featuredSports = SPORTS.slice(0, 7);

const steps = [
  {
    icon: Search,
    title: 'Find your ground',
    text: 'Set your location, then compare real courts, prices and reviews nearby.',
  },
  {
    icon: CalendarCheck,
    title: 'Pick a real slot',
    text: 'See live open slots, choose the time that suits your group and hold it while you check out.',
  },
  {
    icon: CalendarCheck,
    title: 'Confirm and play',
    text: 'Confirm the slot instantly and settle up at the venue when you arrive.',
  },
];

const sectionPad = 'py-16 sm:py-20 lg:py-24';

export default function Home() {
  const navigate = useNavigate();
  const [location, setLocation] = useState(readStoredLocation);
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // The navbar selector owns the shared location; mirror it here.
  useEffect(() => onLocationChange(() => setLocation(readStoredLocation())), []);

  useEffect(() => {
    // Highlighted facilities follow the selected origin, so an older response
    // must never overwrite a newer location's distances.
    let alive = true;
    const controller = new AbortController();
    setLoading(true);
    setError('');

    facilityApi
      .list(
        {
          limit: 6,
          sort: location ? 'nearest' : 'recommended',
          ...(location ? { lat: location.latitude, lng: location.longitude } : {}),
        },
        { signal: controller.signal }
      )
      .then((response) => {
        if (!alive) return;
        setFacilities(response.data || []);
      })
      .catch((requestError) => {
        if (!alive || requestError.name === 'AbortError') return;
        setError(requestError.message || 'Could not load featured facilities.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [location?.latitude, location?.longitude, reloadKey]);

  function handleLocationSelect(next) {
    setLocation(next);
    storeLocation(next);
  }

  function handleLocationClear() {
    setLocation(null);
    clearStoredLocation();
  }

  function goToResults() {
    // One canonical discovery route. Location still travels as coordinates so
    // the results stay anchored to the place the visitor chose.
    navigate(discoveryPath(location, { sort: DISCOVERY_SORT_DEFAULT }));
  }

  return (
    <div>
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative isolate overflow-hidden bg-pine text-white">
        <img
          src="https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1800&q=85"
          alt="Floodlit football turf at night"
          className="absolute inset-0 h-full w-full object-cover object-[62%_center] opacity-60"
        />
        {/* The overlay is strongest behind the type and lets the turf emerge on
            the right, so the photograph frames the headline instead of
            competing with it. */}
        <div className="absolute inset-0 bg-gradient-to-r from-pine via-pine/90 to-pine/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-pine via-transparent to-pine/40" />

        <div className="container-page relative pb-10 pt-24 sm:pb-14 sm:pt-28 lg:pb-16 lg:pt-32">
          <div className="max-w-4xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65 backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-lime" />
              </span>
              Discover. Compare. Play.
            </div>

            <h1 className="mt-6 font-display text-[clamp(2.7rem,9.5vw,5.6rem)] font-semibold leading-[0.93] tracking-[-0.045em]">
              <span className="block">Find your court.</span>
              <span className="mt-1 block font-editorial text-[0.96em] font-normal italic leading-[0.95] tracking-[-0.02em] text-lime">
                Make your game.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-white/70 sm:text-lg sm:leading-8">
              From a quick match to your next big game, discover great sports venues,
              compare courts and find a time that works.
            </p>

            <div className="relative z-20 mt-6 rounded-[1.75rem] border border-white/15 bg-white/[0.07] p-2 shadow-lift backdrop-blur-md">
              {/* One control strip. The location field and the primary action
                  share the same height, radius and vertical rhythm at every
                  breakpoint, and the field's text truncates rather than pushing
                  the buttons outside the strip. */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <div className="flex h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-surface px-4 text-ink">
                  <MapPin className="h-5 w-5 shrink-0 text-lime-dark" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
                      Your location
                    </p>
                    <p className="truncate text-sm font-semibold">
                      {location?.label || 'Set your location'}
                    </p>
                  </div>
                  {/* The field above already draws the pin and the place name,
                      so the trigger is the action only — not a second pin. */}
                  <LocationMenu
                    variant="prominent"
                    showIcon={false}
                    value={location}
                    onSelect={handleLocationSelect}
                    onClear={handleLocationClear}
                  />
                </div>
                <button
                  type="button"
                  onClick={goToResults}
                  className="btn-accent h-16 w-full shrink-0 justify-center rounded-2xl px-6 text-[15px] sm:w-auto"
                >
                  <Search className="h-4 w-4 shrink-0" />
                  Find courts near me
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/50">
              <span className="font-medium uppercase tracking-[0.14em] text-white/40">Popular</span>
              {popularSports.map((key) => (
                <Link
                  key={key}
                  to={discoveryPath(location, { sport: key, sort: DISCOVERY_SORT_DEFAULT })}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-white/75 transition hover:border-lime/50 hover:bg-white/10 hover:text-white"
                >
                  {SPORT_LABELS[key]}
                </Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-4 text-sm text-white/55">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-lime" /> Approved venues
              </span>
              <span className="flex items-center gap-2">
                <SportIcon sport="tennis" className="h-4 w-4 text-lime" /> {SPORTS.length} sports
              </span>
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-lime" /> Book now. Pay at the venue.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- Sports index */}
      <section className="border-b border-line bg-surface/70">
        <div className="container-page flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-4">
          <p className="eyebrow flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="h-px w-6 bg-lime-dark" />
            Popular sports
          </p>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {featuredSports.map((item) => (
              <Link
                key={item.key}
                to={discoveryPath(location, { sport: item.key, sort: DISCOVERY_SORT_DEFAULT })}
                className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-soft transition hover:border-ink/20 hover:bg-canvas hover:text-ink"
              >
                <SportIcon sport={item.key} className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- Categories */}
      <section className={`container-page ${sectionPad}`}>
        <SectionHeading
          eyebrow="Browse by category"
          title="Find the right kind of court"
          description="Start with the way you want to play. Every category opens a filtered, live view of approved venues."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <Link
              key={category.title}
              to={discoveryPath(location, { sport: category.sport, sort: DISCOVERY_SORT_DEFAULT })}
              className="group relative overflow-hidden rounded-[1.5rem] border border-line bg-surface focus-ring"
            >
              <ImageWithFallback
                src={category.image}
                alt={category.title}
                className="aspect-[3/4] w-full"
                imageClassName="transition duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-pine via-pine/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <p className="font-display text-xl font-semibold tracking-tight">{category.title}</p>
                <p className="mt-1 text-xs leading-5 text-white/70">{category.text}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-lime">
                  Explore
                  <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------ Featured */}
      <section className={`container-page border-t border-line ${sectionPad}`}>
        <SectionHeading
          eyebrow="Handpicked venues"
          title="Popular places to play"
          description="A few well-loved courts and turfs. Every listing is approved before it appears here."
          action={
            <Link
              to={discoveryPath(location, { sort: DISCOVERY_SORT_DEFAULT })}
              className="btn-secondary"
            >
              Explore all
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-3xl border border-line bg-surface"
              >
                <Skeleton className="aspect-[4/3] rounded-none" />
                <div className="space-y-3 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-7 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        ) : facilities.length === 0 ? (
          <div className="card px-6 py-12 text-center">
            <h3 className="text-lg font-semibold">No facilities yet</h3>
            <p className="mt-2 text-sm text-ink-soft">
              We&apos;re adding new venues all the time. Try exploring all facilities or check
              back soon.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {facilities.map((facility) => (
              <FacilityCard key={facility.id} facility={facility} />
            ))}
          </div>
        )}
      </section>

      {/* --------------------------------------------------------- How it works */}
      <section className="bg-pine text-white">
        <div className={`container-page ${sectionPad}`}>
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="eyebrow text-lime">How it works</p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl">
                Three steps from search to
                <span className="ml-2 font-editorial font-normal italic text-lime">
                  game time.
                </span>
              </h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-white/60">
                No phone calls, no “is 7 PM free?” messages. Availability, pricing and
                confirmation are handled by the platform.
              </p>
            </div>

            <ol className="divide-y divide-white/10 border-t border-white/10">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-5 py-6 first:pt-6 sm:gap-7">
                    <span className="font-editorial text-3xl italic leading-none text-lime/90 sm:text-4xl">
                      0{index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 text-lime" />
                        <h3 className="font-display text-lg font-semibold">{step.title}</h3>
                      </div>
                      <p className="mt-2 max-w-lg text-sm leading-6 text-white/55">
                        {step.text}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- Host CTA */}
      <section className={`container-page ${sectionPad}`}>
        <div className="relative overflow-hidden rounded-[2rem] border border-line bg-surface px-6 py-10 shadow-card sm:px-10 sm:py-12 lg:px-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-lime/15 blur-3xl"
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow flex items-center gap-2">
                <span aria-hidden="true" className="h-px w-6 bg-lime-dark" />
                For facility hosts
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Put your courts
                <span className="ml-2 font-editorial font-normal italic text-ink-soft">
                  on the map.
                </span>
              </h2>
              <p className="mt-3 text-sm leading-6 text-ink-soft">
                Create a listing, add your courts and start receiving bookings. The host
                console is built around one idea: keep the calendar truthful.
              </p>
            </div>
            <Link to="/register?role=host" className="btn-primary shrink-0">
              List your venue
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="relative mt-8 grid gap-3 border-t border-line pt-6 text-sm text-ink-soft sm:grid-cols-3">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-lime-dark" /> Admin-approved listings
            </span>
            <span className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-lime-dark" /> Real-time availability
            </span>
            <span className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-lime-dark" /> Confirm without online payment
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

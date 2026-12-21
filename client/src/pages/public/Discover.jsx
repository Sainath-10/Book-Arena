import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpDown, MapPin, SlidersHorizontal, Trophy, X } from 'lucide-react';
import { facilityApi } from '../../api/index.js';
import FacilityCard from '../../components/FacilityCard.jsx';
import Dropdown from '../../components/ui/Dropdown.jsx';
import SportIcon from '../../components/ui/SportIcon.jsx';
import UnifiedSearch from '../../components/search/UnifiedSearch.jsx';
import LocationMenu from '../../components/location/LocationMenu.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback.jsx';
import { AMENITIES, SPORTS } from '../../utils/constants.js';
import { classNames, formatMoney } from '../../utils/format.js';
import {
  applyLocationToParams,
  clearStoredLocation,
  isValidSearchLocation,
  locationFromParams,
  readStoredLocation,
  storeLocation,
} from '../../utils/location.js';

const defaultFilters = {
  search: '',
  sport: '',
  maxPrice: '',
  minRating: '',
  amenities: '',
  sort: 'recommended',
  page: '1',
};

const sportOptions = [
  { value: '', label: 'All sports' },
  ...SPORTS.map((sport) => ({ value: sport.key, label: sport.label })),
];

const ratingOptions = [
  { value: '', label: 'Any' },
  { value: '3', label: '3.0+' },
  { value: '4', label: '4.0+' },
  { value: '4.5', label: '4.5+' },
];

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-7 w-full" />
      </div>
    </div>
  );
}

function pillClass(active) {
  return classNames(
    'min-h-9 rounded-lg border px-2.5 py-2 text-xs font-semibold transition',
    active
      ? 'border-lime-dark bg-lime/25 text-ink'
      : 'border-line bg-surface text-ink-soft hover:border-ink/30 hover:bg-canvas hover:text-ink'
  );
}

export default function Discover() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const [facilities, setFacilities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const paramsKey = searchParams.toString();

  const location = useMemo(() => {
    const fromUrl = locationFromParams(searchParams);
    if (fromUrl) {
      return { ...fromUrl, name: fromUrl.label.split(',')[0] };
    }
    return null;
  }, [paramsKey]);

  const filters = useMemo(() => {
    const values = {};
    Object.keys(defaultFilters).forEach((key) => {
      values[key] = searchParams.get(key) || defaultFilters[key];
    });
    // With a location selected, nearest-first is the default view. Without one
    // there is no distance to sort by, so fall back to recommended.
    if (location) {
      if (!searchParams.get('sort')) values.sort = 'nearest';
    } else if (values.sort === 'nearest') {
      values.sort = 'recommended';
    }
    return values;
  }, [paramsKey, location]);

  const selectedAmenities = useMemo(
    () => (filters.amenities ? filters.amenities.split(',') : []),
    [filters.amenities]
  );

  const activeFilterCount =
    ['sport', 'maxPrice', 'minRating'].filter((key) => filters[key]).length +
    selectedAmenities.length;
  const hasAnyFilter = Boolean(filters.search) || activeFilterCount > 0;

  const sortOptions = [
    { value: 'recommended', label: 'Recommended' },
    ...(location ? [{ value: 'nearest', label: 'Nearest first' }] : []),
    { value: 'price_asc', label: 'Price: low to high' },
    { value: 'rating_desc', label: 'Highest rated' },
  ];

  // If a visitor lands here without coords, reuse their last chosen location.
  useEffect(() => {
    if (locationFromParams(searchParams)) return;
    const stored = readStoredLocation();
    if (!stored) return;

    setSearchParams(
      (current) => {
        if (current.get('lat')) return current;
        const next = new URLSearchParams(current);
        applyLocationToParams(next, stored);
        return next;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (location) storeLocation(location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.latitude, location?.longitude, location?.label]);

  useEffect(() => {
    let alive = true;
    // A request belongs to exactly one set of inputs. Changing the location or
    // any filter aborts the previous request so its response cannot land late.
    const controller = new AbortController();
    setLoading(true);
    setError('');

    facilityApi
      .list({
        lat: location?.latitude,
        lng: location?.longitude,
        search: filters.search,
        sport: filters.sport,
        maxPrice: filters.maxPrice,
        minRating: filters.minRating,
        amenities: filters.amenities,
        sort: filters.sort,
        page: filters.page,
        limit: 12,
      }, { signal: controller.signal })
      .then((response) => {
        if (!alive) return;
        const rows = response.data || [];
        setFacilities(rows);
        setPagination(response.pagination || { page: 1, pages: 1, total: 0 });
      })
      .catch((requestError) => {
        if (!alive || requestError.name === 'AbortError') return;
        setError(requestError.message || 'Could not load facilities.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [paramsKey, reloadKey, location?.latitude, location?.longitude]);

  function updateParams(updates) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      Object.entries(updates).forEach(([key, value]) => {
        // A first page is the default, so it never needs to sit in the URL.
        if (
          value === undefined ||
          value === null ||
          value === '' ||
          (key === 'page' && String(value) === '1')
        ) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      return next;
    });
  }

  function toggleAmenity(key) {
    const next = selectedAmenities.includes(key)
      ? selectedAmenities.filter((item) => item !== key)
      : [...selectedAmenities, key];
    updateParams({ amenities: next.join(','), page: '1' });
  }

  function resetFilters() {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      ['sport', 'maxPrice', 'minRating', 'amenities', 'sort', 'search', 'page'].forEach((key) =>
        next.delete(key)
      );
      return next;
    });
  }

  function handleQuery(text) {
    // One source of truth: the URL parameter. Replacing the query replaces the
    // active chip and the input together, and an empty query removes the filter.
    updateParams({ search: text.trim(), page: '1' });
  }

  function handleLocationSelect(next) {
    if (!isValidSearchLocation(next)) return;
    storeLocation(next);
    updateParams({
      lat: next.latitude,
      lng: next.longitude,
      place: next.label,
      page: '1',
    });
  }

  function handleLocationClear() {
    clearStoredLocation();
    updateParams({ lat: '', lng: '', place: '', page: '1' });
  }

  // The search term is not repeated as a chip: the field already shows it and
  // carries its own clear button, and a chip that appeared mid-typing would
  // push the whole results grid down.
  const activeChips = [
    filters.sport && {
      key: 'sport',
      label: SPORTS.find((sport) => sport.key === filters.sport)?.label || filters.sport,
      clear: () => updateParams({ sport: '', page: '1' }),
    },
    filters.maxPrice && {
      key: 'maxPrice',
      label: `Up to ${formatMoney(Number(filters.maxPrice) * 100)}`,
      clear: () => updateParams({ maxPrice: '', page: '1' }),
    },
    filters.minRating && {
      key: 'minRating',
      label: `${filters.minRating}★ & up`,
      clear: () => updateParams({ minRating: '', page: '1' }),
    },
    ...selectedAmenities.map((amenity) => ({
      key: `amenity-${amenity}`,
      label: AMENITIES.find((item) => item.key === amenity)?.label || amenity,
      clear: () => toggleAmenity(amenity),
    })),
  ].filter(Boolean);

  const filterFields = (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Filters</p>
        <button
          type="button"
          onClick={resetFilters}
          disabled={!hasAnyFilter}
          className="rounded-full px-2 py-1 text-xs font-semibold text-ink-soft transition hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-soft"
        >
          Clear all
        </button>
      </div>

      {activeChips.length > 0 ? (
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
            Applied filters
          </p>
          <div className="flex flex-wrap gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-soft transition hover:border-ink/25 hover:text-ink"
                onClick={chip.clear}
              >
                <span className="truncate">{chip.label}</span>
                <X className="h-3 w-3 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor="max-price">
          Maximum price
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-soft">
            ₹
          </span>
          <input
            id="max-price"
            type="number"
            inputMode="numeric"
            min="0"
            placeholder="No limit"
            value={filters.maxPrice}
            onChange={(event) => updateParams({ maxPrice: event.target.value, page: '1' })}
            className="input h-10 pl-7"
          />
        </div>
        <p className="mt-1 text-[11px] text-ink-soft">Per slot</p>
      </div>

      <div>
        <p className="label">Minimum rating</p>
        <div className="grid grid-cols-4 gap-1.5">
          {ratingOptions.map((option) => (
            <button
              key={option.value || 'any'}
              type="button"
              onClick={() => updateParams({ minRating: option.value, page: '1' })}
              className={pillClass(filters.minRating === option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="label">Amenities</p>
        {/* One amenity per row in a single column. Nothing is height-capped, so
            all twelve options stay visible and the section never grows a
            scrollbar of its own. The whole row is the control: no checkbox
            graphic, just a lime-tinted selected state. */}
        <div className="flex flex-col gap-1.5">
          {AMENITIES.map((amenity) => {
            const checked = selectedAmenities.includes(amenity.key);
            return (
              <button
                key={amenity.key}
                type="button"
                onClick={() => toggleAmenity(amenity.key)}
                aria-pressed={checked}
                title={amenity.label}
                className={classNames(
                  'flex w-full min-w-0 cursor-pointer items-center rounded-xl border px-3 py-2.5 text-left text-xs transition',
                  checked
                    ? 'border-lime-dark bg-lime/20 font-semibold text-ink hover:bg-lime/30'
                    : 'border-line/80 bg-surface font-medium text-ink-soft hover:border-ink/20 hover:bg-canvas hover:text-ink'
                )}
              >
                <span className="min-w-0 truncate">{amenity.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mb-5">
        <div>
          <p className="eyebrow">Explore Book Arena</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Find a court near you
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-soft" aria-live="polite">
            <MapPin className="h-4 w-4" />
            {pagination.total || 0} approved{' '}
            {pagination.total === 1 ? 'facility' : 'facilities'}
            {location ? ` near ${location.name}` : ' across Book Arena'}
          </p>
        </div>
      </div>

      {/* One toolbar with a real hierarchy rather than four equal boxes: the name
          search takes every pixel the other controls do not need, the location is
          wide enough for a place name, and each select is sized to its own
          longest option. All of them share one height, radius, border and gap.
          On phones every control gets its own full-width row; on tablet the
          search and location span a row and the two selects share the next.
          items-start keeps the triggers on one line while the suggestion
          popover floats above the results. */}
      <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_232px_168px_196px] lg:items-start">
        <UnifiedSearch
          mode="facility"
          query={filters.search}
          onFacilitySelect={(facility) => navigate(`/facilities/${facility.slug}`)}
          onQuery={handleQuery}
          onQueryChange={handleQuery}
          onClear={() => updateParams({ search: '', page: '1' })}
          placeholder="Search facilities by name"
          className="min-w-0 sm:col-span-2 lg:col-span-1"
          inputClassName="h-11"
        />
        {/* Location is a coordinate, not a text query, so it stays a separate
            control beside the facility-name search. */}
        <LocationMenu
          variant="field"
          value={location}
          onSelect={handleLocationSelect}
          onClear={handleLocationClear}
          className="min-w-0 sm:col-span-2 lg:col-span-1"
        />
        <Dropdown
          value={filters.sport}
          onChange={(value) => updateParams({ sport: value, page: '1' })}
          options={sportOptions}
          ariaLabel="Filter by sport"
          className="min-w-0"
          buttonClassName="h-11 rounded-xl border border-line/80 bg-surface px-3 hover:border-ink/25 hover:bg-canvas/60 aria-expanded:border-ink/30 aria-expanded:bg-canvas"
          renderLeading={(option) =>
            option?.value ? (
              <SportIcon sport={option.value} className="h-4 w-4 shrink-0 text-lime-dark" />
            ) : (
              <Trophy className="h-4 w-4 shrink-0 text-ink-soft" />
            )
          }
        />
        <Dropdown
          value={filters.sort}
          onChange={(value) => updateParams({ sort: value, page: '1' })}
          options={sortOptions}
          ariaLabel="Sort facilities"
          className="min-w-0"
          buttonClassName="h-11 rounded-xl border border-line/80 bg-surface px-3 hover:border-ink/25 hover:bg-canvas/60 aria-expanded:border-ink/30 aria-expanded:bg-canvas"
          renderLeading={() => (
            <ArrowUpDown className="h-4 w-4 shrink-0 text-ink-soft" />
          )}
        />
        <button
          type="button"
          className="btn-secondary relative h-11 justify-center sm:col-span-2 lg:hidden"
          onClick={() => setShowFilters(true)}
        >
          <SlidersHorizontal className="h-4 w-4" /> Filters
          {activeFilterCount > 0 ? (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-canvas">
              {activeFilterCount}
            </span>
          ) : null}
        </button>
      </div>

      <div className="grid gap-7 lg:grid-cols-[232px_1fr]">
        {/* The panel sits in the page flow — no height cap and no internal
            scrollbar — so every filter option, including all twelve amenities,
            is reachable by scrolling the page itself. */}
        <aside className="hidden lg:block">
          <div className="card p-5">{filterFields}</div>
        </aside>

        <div>
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
          ) : facilities.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title={
                hasAnyFilter
                  ? 'No facilities match these filters'
                  : 'No facilities are listed here yet'
              }
              description={
                hasAnyFilter
                  ? 'Try widening the price range, clearing a filter or choosing a different nearby area.'
                  : 'Approved venues appear here as hosts publish them. Try a different sport or check back soon.'
              }
              action={
                hasAnyFilter ? (
                  <button type="button" className="btn-primary" onClick={resetFilters}>
                    Clear filters
                  </button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {facilities.map((facility) => (
                  <FacilityCard key={facility.id} facility={facility} />
                ))}
              </div>
              <Pagination
                page={pagination.page}
                pages={pagination.pages}
                onChange={(page) => updateParams({ page })}
              />
            </>
          )}
        </div>
      </div>

      <Modal
        open={showFilters}
        onClose={() => setShowFilters(false)}
        title="Filter facilities"
        size="sm"
        footer={
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowFilters(false)}
          >
            Show results
          </button>
        }
      >
        {filterFields}
      </Modal>
    </div>
  );
}

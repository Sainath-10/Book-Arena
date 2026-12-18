import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Building2, Loader2, MapPin, Search, X } from 'lucide-react';
import { forwardGeocode, hasMapboxToken } from '../../api/geocoding.js';
import { facilityApi } from '../../api/index.js';
import { classNames } from '../../utils/format.js';

// One input handles two kinds of intent: a place to search from, or a facility
// to open. Mapbox is only asked about plausible place names, and only after the
// user pauses typing.
const DEBOUNCE_MS = 600;
const MIN_CHARS = 3;
const MAX_LOCATIONS = 5;
const MAX_FACILITIES = 5;

/**
 * mode="location" is used where only coordinates make sense (host venue form).
 */
export default function UnifiedSearch({
  mode = 'all',
  value = null,
  // A facility-name query owned by the page (URL state). When it is passed the
  // field mirrors it, so a reload or the back button never leaves a stale term
  // in the box, and clearing the field clears the results too.
  query,
  onClear,
  // Live query updates while typing, so an active filter can never show a term
  // the field no longer contains.
  onQueryChange,
  onLocationSelect,
  onLocationClear,
  onFacilitySelect,
  onQuery,
  onTextChange,
  placeholder = 'Search facilities, areas or cities',
  className = '',
  inputClassName = '',
  autoFocus = false,
  ariaLabel = 'Search facilities, areas or cities',
}) {
  const [text, setText] = useState(query ?? value?.label ?? '');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locations, setLocations] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [error, setError] = useState('');
  const [debouncing, setDebouncing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  // Enter means "run this search" until the user deliberately moves through the
  // suggestions with the arrow keys. Without this a search would always open the
  // first suggestion instead of the results the visitor asked for.
  const [navigated, setNavigated] = useState(false);

  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();
  const requestRef = useRef(0);
  const queryTimerRef = useRef(null);

  const term = text.trim();
  const canSuggest = term.length >= MIN_CHARS;

  const options = [
    ...locations.map((location) => ({ kind: 'location', item: location })),
    ...facilities.map((facility) => ({ kind: 'facility', item: facility })),
  ];

  useEffect(() => {
    if (value?.label !== undefined && value?.label !== text) setText(value?.label || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.label]);

  useEffect(() => {
    if (query === undefined) return;
    // Whitespace-only differences are not a real change, so the caret is not
    // yanked back to the end while somebody is still typing.
    setText((current) => (current.trim() === query ? current : query));
  }, [query]);

  useEffect(
    () => () => {
      if (queryTimerRef.current) window.clearTimeout(queryTimerRef.current);
    },
    []
  );

  useEffect(() => {
    function handleOutside(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open || !canSuggest) {
      setLocations([]);
      setFacilities([]);
      setLoading(false);
      setDebouncing(false);
      setError('');
      setActiveIndex(-1);
      return undefined;
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setDebouncing(false);
      setLoading(true);
      setError('');

      // Our own catalogue answers first. Only when nothing we host matches does
      // Mapbox get asked, so facility names never spend geocoding requests.
      const facilityValue =
        mode === 'location'
          ? []
          : await facilityApi
              .list({ search: term, limit: MAX_FACILITIES, sort: 'recommended' })
              .then((response) => response.data || [])
              .catch(() => []);

      if (requestRef.current !== requestId || controller.signal.aborted) return;

      const matchedFacility = facilityValue.some((facility) =>
        String(facility.name || '').toLowerCase().includes(term.toLowerCase())
      );
      const shouldGeocode = hasMapboxToken && mode !== 'facility' && !matchedFacility;

      let locationValue = [];
      if (shouldGeocode) {
        try {
          locationValue = await forwardGeocode(term, {
            signal: controller.signal,
            limit: MAX_LOCATIONS,
            // Bias suggestions towards the area the user already picked.
            proximity:
              value?.latitude !== undefined && value?.longitude !== undefined
                ? { latitude: value.latitude, longitude: value.longitude }
                : undefined,
          });
        } catch (geocodeError) {
          if (geocodeError.name === 'AbortError') return;
          locationValue = [];
          setError('Could not load location suggestions. You can still search by facility name.');
        }
      }

      if (requestRef.current !== requestId || controller.signal.aborted) return;

      setLocations(locationValue.slice(0, MAX_LOCATIONS));
      setFacilities(facilityValue.slice(0, MAX_FACILITIES));
      setActiveIndex(0);
      setLoading(false);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, open, mode, canSuggest, value?.latitude, value?.longitude]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document
      .getElementById(`${listId}-option-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, listId, open]);

  function changeText(next) {
    setText(next);
    setOpen(true);
    setNavigated(false);
    onTextChange?.(next);

    // Suggestions describe the previous term, so they are dropped immediately
    // and any in-flight response is invalidated before the next request starts.
    requestRef.current += 1;
    setLocations([]);
    setFacilities([]);
    setError('');
    setActiveIndex(-1);
    setLoading(false);
    setDebouncing(next.trim().length >= MIN_CHARS);

    if (!onQueryChange) return;
    if (queryTimerRef.current) window.clearTimeout(queryTimerRef.current);
    queryTimerRef.current = window.setTimeout(() => onQueryChange(next.trim()), 350);
  }

  function selectOption(option) {
    setOpen(false);
    setActiveIndex(-1);
    setNavigated(false);

    if (option.kind === 'location') {
      setText(option.item.label);
      onTextChange?.(option.item.label);
      onLocationSelect?.(option.item);
      return;
    }

    setFacilities([]);
    onFacilitySelect?.(option.item);
  }

  function clear() {
    if (queryTimerRef.current) window.clearTimeout(queryTimerRef.current);
    setText('');
    setLocations([]);
    setFacilities([]);
    setError('');
    setOpen(false);
    onTextChange?.('');
    onLocationClear?.();
    onClear?.();
    inputRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!open) {
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      event.preventDefault();
      setNavigated(true);
      setActiveIndex((current) => {
        const offset = event.key === 'ArrowDown' ? 1 : -1;
        const next = current + offset;
        if (next < 0) return options.length - 1;
        if (next >= options.length) return 0;
        return next;
      });
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();

      // Only a suggestion the visitor actually navigated to is opened; a plain
      // Enter submits the typed term and keeps it in the field.
      if (open && navigated && activeIndex >= 0 && options[activeIndex]) {
        selectOption(options[activeIndex]);
        return;
      }

      submitQuery();
    }
  }

  function submitQuery() {
    const value = text.trim();
    if (!value) return;
    if (queryTimerRef.current) window.clearTimeout(queryTimerRef.current);
    // The term stays in the input on purpose: the visitor can see and edit the
    // query that produced the visible results.
    setOpen(false);
    setNavigated(false);
    setActiveIndex(-1);
    if (mode === 'location') {
      onQuery?.(value);
      return;
    }
    onQuery?.(value);
  }

  const showPanel = open && canSuggest;

  return (
    <div ref={rootRef} className={classNames('relative', className)}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 shrink-0 text-ink" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoFocus={autoFocus}
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          onChange={(event) => changeText(event.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className={classNames(
            'input h-11 pl-11 pr-10 hover:border-ink/25 placeholder:text-ink-soft',
            inputClassName
          )}
        />
        {text ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="focus-ring absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-canvas text-ink-soft transition hover:bg-line/60 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {showPanel ? (
        /* Anchored to the field and lifted out of the page flow: suggestions
           float over the results instead of growing the toolbar, so the filter
           panel and the facility grid never move while somebody types. */
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-[60] mt-2 max-h-[min(360px,50vh)] w-full origin-top animate-scale-in overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 text-left shadow-card"
        >
          {loading || debouncing ? (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-ink-soft">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </p>
          ) : null}

          {!loading && !debouncing && locations.length > 0 ? (
            <div className="pb-1">
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Locations
              </p>
              {locations.map((location, index) => (
                <button
                  key={`loc-${location.id}`}
                  id={`${listId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={activeIndex === index}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectOption({ kind: 'location', item: location })}
                  className={classNames(
                    'flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition',
                    activeIndex === index ? 'bg-canvas' : 'hover:bg-canvas'
                  )}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {location.name}
                    </span>
                    <span className="block truncate text-xs text-ink-soft">
                      {location.placeFormatted || location.label}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {!loading && !debouncing && facilities.length > 0 ? (
            <div className="pb-1">
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Facilities
              </p>
              {facilities.map((facility, offset) => {
                const index = locations.length + offset;
                return (
                  <button
                    key={`fac-${facility.id}`}
                    id={`${listId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectOption({ kind: 'facility', item: facility })}
                    className={classNames(
                      'flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition',
                      activeIndex === index ? 'bg-canvas' : 'hover:bg-canvas'
                    )}
                  >
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">
                        {facility.name}
                      </span>
                      <span className="block truncate text-xs text-ink-soft">
                        {[facility.area, facility.city].filter(Boolean).join(', ')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {!loading && !debouncing && options.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink-soft">
              No locations or facilities match “{term}”.
            </p>
          ) : null}

          {error ? (
            <p className="flex items-start gap-2 px-3 py-2 text-xs text-error">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}

          {!loading && !debouncing && options.length > 0 ? (
            <button
              type="button"
              onClick={submitQuery}
              className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-line px-3 py-2 text-left text-xs font-semibold text-ink-soft transition hover:text-ink"
            >
              <Search className="h-3.5 w-3.5" />
              Search all results for “{term}”
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

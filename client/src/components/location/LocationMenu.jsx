import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Loader2, MapPin, Navigation, X } from 'lucide-react';
import UnifiedSearch from '../search/UnifiedSearch.jsx';
import { classNames } from '../../utils/format.js';

// Mapbox GL only loads when someone actually opens the map picker. A failed
// chunk (offline, blocked download) falls back to a message instead of
// rejecting the lazy import and blanking the page it was opened from.
const MapPickerModal = lazy(() =>
  import('./MapPickerModal.jsx').catch(() => ({ default: MapUnavailable }))
);
import { hasMapboxToken, reverseGeocode } from '../../api/geocoding.js';

function sameBox(a, b) {
  if (!a || !b) return false;
  return a.left === b.left && a.top === b.top && a.width === b.width;
}

function MapUnavailable({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Map unavailable"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 text-center shadow-lift">
        <p className="text-sm font-semibold">The map could not load</p>
        <p className="mt-2 text-xs leading-5 text-ink-soft">
          Check your connection and try again, or pick a location by searching above.
        </p>
        <button type="button" className="btn-secondary mt-4 w-full" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

/**
 * Navbar entry point for the one shared customer location.
 *
 * Three ways in — autocomplete, an interactive map pin, or the device's
 * location — and every one of them lands in the same `onSelect` after the user
 * confirms, so nothing is ever overwritten by merely typing a query.
 */
export default function LocationMenu({
  value,
  onSelect,
  onClear,
  // pill = navbar, prominent = hero, field = filter toolbar
  variant = 'pill',
  // The hero places the trigger inside a field that already shows a pin and the
  // chosen place, so the trigger draws the label only. One field, one pin.
  showIcon = true,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [pending, setPending] = useState(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [placement, setPlacement] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  // The panel lives in a portal and is positioned from the trigger's box, so a
  // narrow screen can never push it off the edge (nor can the blurred header
  // clip it). Width and left edge are clamped to the viewport.
  //
  // Vertically it prefers the space below the trigger and is never scrolled
  // inside: the whole picker stays visible. Its measured height is what decides
  // the placement, so when a short viewport cannot hold it below the trigger it
  // is lifted just enough to fit rather than cut off or scrolled.
  function measurePlacement() {
    // Measure the button itself, not its wrapper: the panel's centre has to
    // match the centre of the control the visitor clicked.
    const trigger = triggerRef.current?.getBoundingClientRect();
    if (!trigger) return null;

    const margin = 16;
    const gap = 10;
    const width = Math.min(360, window.innerWidth - margin * 2);
    // Every trigger — navbar pill, hero card and filter field — centres the panel
    // on itself, so the dropdown always reads as belonging to the control that
    // opened it instead of to the page edge. Viewport clamping still wins on
    // narrow screens, where the panel is wider than the trigger can reach.
    const preferred = trigger.left + trigger.width / 2 - width / 2;
    const left = Math.max(margin, Math.min(preferred, window.innerWidth - width - margin));

    const below = Math.round(trigger.bottom + gap);
    // Height from the previous paint; a resize observer re-places the panel when
    // its content (search suggestions, pending card) changes the height.
    const height = popoverRef.current?.offsetHeight ?? 0;
    const limit = window.innerHeight - margin;
    const top = height
      ? Math.min(below, Math.max(margin, limit - height))
      : Math.max(margin, Math.min(below, limit));

    return { left: Math.round(left), top: Math.round(top), width: Math.round(width) };
  }

  function placePopover() {
    const next = measurePlacement();
    if (!next) return;
    // Identical boxes are dropped, so scrolling the page does not re-render the
    // panel on every scroll event.
    setPlacement((current) => (sameBox(current, next) ? current : next));
  }

  useEffect(() => {
    if (!open) return undefined;
    placePopover();

    // The picker has no internal scrolling, so its placement follows its own
    // height: when the pending card appears the panel may need to move up.
    const node = popoverRef.current;
    let observer;
    if (node && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => placePopover());
      observer.observe(node);
    }

    function handlePointer(event) {
      const insideTrigger = rootRef.current?.contains(event.target);
      const insidePanel = popoverRef.current?.contains(event.target);
      if (!insideTrigger && !insidePanel) closePopover();
    }
    function handleKey(event) {
      if (event.key === 'Escape') {
        setMapOpen(false);
        closePopover();
        // Closing from the keyboard must not drop focus onto <body>.
        triggerRef.current?.focus();
      }
    }
    function handleViewportChange(event) {
      // The panel scrolls internally; its own scroll must not reposition it.
      if (popoverRef.current?.contains(event.target)) return;
      placePopover();
    }

    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open]);

  const label = value?.label ? value.label.split(',')[0] : 'Select location';
  // The hero card has two states: nothing pinned (the trigger opens the picker)
  // and a location pinned (the trigger clears it). Clear is an action, not a
  // way into the picker, so it never opens the dropdown.
  const canClear = variant === 'prominent' && Boolean(value) && Boolean(onClear);
  const triggerLabel =
    variant === 'prominent' ? (canClear ? 'Clear' : 'Pin location') : label;

  function handleTrigger() {
    if (canClear) {
      closePopover();
      onClear();
      return;
    }
    if (open) closePopover();
    else startSession();
  }

  // Opening starts a clean selection session. The confirmed location in `value`
  // is left untouched, so closing or cancelling can never lose it.
  function startSession() {
    setPending(null);
    setGeoError('');
    setLocating(false);
    placePopover();
    setOpen(true);
  }

  function closePopover() {
    setOpen(false);
    setPending(null);
    setGeoError('');
    setLocating(false);
  }

  function confirmPending() {
    if (!pending) return;
    onSelect(pending);
    setPending(null);
    setGeoError('');
    setOpen(false);
  }

  // Clearing is a finished action, not a half-state: the confirmed location is
  // removed upstream, the pending choice is dropped and the panel closes, so no
  // part of the interface keeps showing (or acting on) the cleared location.
  function clearCurrentLocation() {
    onClear?.();
    setPending(null);
    setGeoError('');
    setLocating(false);
    setOpen(false);
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setGeoError('This browser does not support location sharing.');
      return;
    }

    setLocating(true);
    setGeoError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        let resolved = null;

        if (hasMapboxToken) {
          try {
            const [result] = await reverseGeocode(longitude, latitude);
            resolved = result || null;
          } catch {
            resolved = null;
          }
        }

        setLocating(false);
        // The coordinates are the location; the address only makes it readable,
        // so a failed lookup still selects the point instead of blocking the
        // user. This runs the same handler a chosen search result runs.
        onSelect({
          latitude,
          longitude,
          label: resolved?.label || 'Current location',
          name: resolved?.name || 'Current location',
          placeFormatted: resolved?.placeFormatted || '',
          locality: resolved?.locality || '',
          city: resolved?.city || '',
          region: resolved?.region || '',
        });
        setPending(null);
        setGeoError('');
        setOpen(false);
      },
      (error) => {
        setLocating(false);
        // Code 1 is a denied permission, 3 is a timeout, anything else is a
        // device failure. Each message says what the user can do next.
        if (error?.code === 1) {
          setGeoError(
            'Location access was blocked. Allow it for this site, then try again — or search or pin a place.'
          );
        } else if (error?.code === 3) {
          setGeoError(
            'Finding your location took too long. Try again — or search or pin a place.'
          );
        } else {
          setGeoError(
            'Your current location could not be determined. Try again — or search or pin a place.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <div ref={rootRef} className={classNames('relative min-w-0', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTrigger}
        aria-expanded={canClear ? undefined : open}
        aria-haspopup={canClear ? undefined : 'dialog'}
        className={classNames(
          'flex items-center transition',
          variant === 'prominent'
            ? 'h-9 shrink-0 gap-1.5 whitespace-nowrap rounded-xl bg-ink px-3 text-sm font-semibold text-canvas hover:bg-ink/90'
            : variant === 'field'
              ? classNames(
                  'h-11 w-full min-w-0 gap-2 rounded-xl border px-3 text-sm font-medium',
                  value
                    ? 'border-lime-dark/50 bg-lime/10 text-ink hover:border-lime-dark/70 hover:bg-lime/15'
                    : 'border-line bg-surface text-ink-soft hover:border-ink/25 hover:bg-canvas/60 hover:text-ink'
                )
              : 'h-9 min-w-0 max-w-[132px] gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink hover:border-ink/20 sm:max-w-[190px] lg:max-w-[150px] xl:max-w-[190px]'
        )}
      >
        {showIcon ? (
          <MapPin
            className={classNames(
              'h-4 w-4 shrink-0',
              variant === 'prominent' ? 'text-lime' : 'text-lime-dark'
            )}
          />
        ) : null}
        <span className="truncate">{triggerLabel}</span>
        {canClear ? (
          <X className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-ink-soft transition ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {open && placement
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Choose your location"
              style={{
                top: placement.top,
                left: placement.left,
                width: placement.width,
              }}
              className="fixed z-50 origin-top animate-scale-in rounded-2xl border border-line bg-surface p-3 text-left shadow-lift"
            >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              Search from
            </p>
            <button
              type="button"
              onClick={closePopover}
              aria-label="Close location selector"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition hover:bg-canvas hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2">
            <UnifiedSearch
              mode="location"
              value={pending}
              autoFocus
              placeholder="Search city, locality or area"
              inputClassName="h-11"
              // Only the temporary choice feeds the field, so reopening the
              // picker always starts from an empty search box.
              onLocationSelect={(next) => setPending(next)}
              onLocationClear={() => setPending(null)}
            />
          </div>

          {pending ? (
            <div className="mt-2 rounded-xl border border-line bg-canvas p-3">
              <p className="truncate text-sm font-medium">{pending.label}</p>
              {pending.placeFormatted ? (
                <p className="mt-0.5 truncate text-xs text-ink-soft">{pending.placeFormatted}</p>
              ) : null}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn-primary flex-1"
                  onClick={confirmPending}
                >
                  Use this location
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPending(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-2">
          {/* Side by side at every width: the panel is never narrower than a
              phone, and two rows of actions would make the picker taller than
              the room it has. Both buttons keep the same height. */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn-secondary h-10 gap-1.5 whitespace-nowrap px-3"
              onClick={() => setMapOpen(true)}
            >
              <MapPin className="h-4 w-4 shrink-0" /> Pin on map
            </button>
            <button
              type="button"
              className="btn-secondary h-10 gap-1.5 whitespace-nowrap px-3"
              onClick={useCurrentLocation}
              disabled={locating}
            >
              {locating ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Navigation className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{locating ? 'Locating…' : 'Use my location'}</span>
            </button>
          </div>

          {geoError ? <p className="mt-2 text-[11px] leading-4 text-error">{geoError}</p> : null}

          {/* The hero clears from its own trigger, so the picker only offers a
              clear action for the navbar and filter variants that have no other
              way to remove a location. No location details are repeated here. */}
          {value && onClear && variant !== 'prominent' ? (
            <button
              type="button"
              onClick={clearCurrentLocation}
              className="btn-secondary mt-2 h-10 w-full gap-1.5 whitespace-nowrap"
            >
              <X className="h-4 w-4 shrink-0" />
              Clear location
            </button>
          ) : null}

              <p className="mt-2 text-[11px] leading-4 text-ink-soft">
                Distances are straight-line approximations from this point.
              </p>
          </div>
            </div>,
            document.body
          )
        : null}

      <Suspense fallback={null}>
        <MapPickerModal
          open={mapOpen}
          initialLocation={value}
          title="Pin your location"
          description="Search for a place, then drop or drag the pin onto the exact spot."
          onClose={() => setMapOpen(false)}
          onConfirm={(next) => {
            // The map's own confirm button is the confirmation step, so apply
            // the pin immediately rather than asking a second time.
            setMapOpen(false);
            setPending(null);
            setGeoError('');
            onSelect(next);
            setOpen(false);
          }}
        />
      </Suspense>
    </div>
  );
}

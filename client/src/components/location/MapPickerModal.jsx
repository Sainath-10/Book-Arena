import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { AlertCircle, Loader2, MapPin, Search, X } from 'lucide-react';
import {
  forwardGeocode,
  hasMapboxToken,
  MAPBOX_TOKEN,
  reverseGeocode,
} from '../../api/geocoding.js';
import { classNames } from '../../utils/format.js';
import Button from '../ui/Button.jsx';

const DEFAULT_CENTER = { longitude: 78.3724, latitude: 17.4487 };
const SEARCH_DEBOUNCE_MS = 600;

// A physical pin: metal shaft with a red head, centred on the exact coordinate.
const PIN_SVG = `
<svg width="34" height="46" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="17" cy="43" rx="7" ry="3" fill="rgba(0,0,0,0.28)"/>
  <path d="M17 44 L11.5 24 H22.5 Z" fill="#8A9196"/>
  <path d="M17 44 L14.5 24 H22.5 Z" fill="#6B7276"/>
  <circle cx="17" cy="15" r="12" fill="#E11D2E"/>
  <circle cx="17" cy="15" r="12" fill="url(#g)" opacity="0.35"/>
  <circle cx="13" cy="11" r="3.4" fill="#fff" opacity="0.65"/>
  <defs>
    <radialGradient id="g" cx="0.32" cy="0.28" r="0.8">
      <stop offset="0" stop-color="#fff"/>
      <stop offset="1" stop-color="#E11D2E"/>
    </radialGradient>
  </defs>
</svg>`;

/**
 * Full-screen map picker. Search moves the map, clicking or dragging the pin
 * repositions it, and the address is resolved once the pin settles.
 */
export default function MapPickerModal({
  open,
  initialLocation,
  title = 'Pin your location',
  description = 'Search for a place, then drop or drag the pin onto the exact spot.',
  confirmLabel = 'Confirm location',
  onClose,
  onConfirm,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const reverseAbortRef = useRef(null);
  const dragTimerRef = useRef(null);
  const searchSeqRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState(null);
  const [resolved, setResolved] = useState(null);
  const [resolving, setResolving] = useState(false);
  const [closing, setClosing] = useState(false);

  const start =
    Number.isFinite(Number(initialLocation?.latitude)) &&
    Number.isFinite(Number(initialLocation?.longitude))
      ? { longitude: Number(initialLocation.longitude), latitude: Number(initialLocation.latitude) }
      : DEFAULT_CENTER;

  // Every open is a brand-new selection session. Search text, suggestions,
  // errors and the temporary pin from the previous session are discarded here;
  // the already confirmed location is never touched until the user confirms.
  useEffect(() => {
    if (!open) return;
    searchSeqRef.current += 1;
    setText('');
    setSuggestions([]);
    setSearchError('');
    setActiveIndex(-1);
    setSearching(false);
    setResolving(false);
    setResolved(null);
    setCoords(null);
    setMapError('');
    setReady(false);
    setClosing(false);
  }, [open]);

  // Lock the page behind the picker while it is open, restoring whatever the
  // body had before (a dashboard page may already have locked it).
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Build the map once per open, and tear it down on close.
  useEffect(() => {
    if (!open) return undefined;

    if (!hasMapboxToken) {
      setMapError(
        'Mapbox is not configured. Add VITE_MAPBOX_TOKEN to the client .env file to pin locations.'
      );
      return undefined;
    }

    const container = mapContainerRef.current;
    if (!container || mapRef.current) return undefined;

    setMapError('');

    let cancelled = false;
    let map;
    let cleanup = null;

    function initMap() {
      if (cancelled || !container) return;

      mapboxgl.accessToken = MAPBOX_TOKEN;

      try {
        map = new mapboxgl.Map({
          container: container,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [start.longitude, start.latitude],
          zoom: 13,
        });
      } catch (error) {
        setMapError(`The map could not start: ${error.message}`);
        return;
      }

      mapRef.current = map;

      // A modal that is measured after the map initialises would otherwise keep a
      // 0×0 canvas. It is re-measured on the next frame, when the viewport
      // changes, and when the container itself changes size.
      const resize = () => {
        if (!cancelled) map.resize();
      };
      const frame = window.requestAnimationFrame(resize);
      const observer =
        typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
      if (observer) observer.observe(container);
      window.addEventListener('resize', resize);

      // Exactly one pin and one set of handlers per open map. `load` fires once,
      // but a late or repeated event must never add a second marker, and the
      // handlers are detached before the map is removed.
      const handleLoad = () => {
        if (cancelled || markerRef.current) return;

        resize();
        setReady(true);

        const el = document.createElement('div');
        el.innerHTML = PIN_SVG;
        el.style.cursor = 'grab';
        el.setAttribute('aria-label', 'Selected location pin');

        markerRef.current?.remove();
        const marker = new mapboxgl.Marker({ element: el, draggable: true })
          .setLngLat([start.longitude, start.latitude])
          .addTo(map);

        markerRef.current = marker;
        setCoords({ longitude: start.longitude, latitude: start.latitude });

        marker.on('dragend', () => {
          const lngLat = marker.getLngLat();
          applyCoords(lngLat.lng, lngLat.lat);
        });
      };

      const handleMapError = (event) => {
        if (cancelled) return;
        const message = event?.error?.message || 'The map tiles failed to load.';
        setMapError(message);
      };

      const handleMapClick = (event) => {
        if (cancelled || !markerRef.current) return;
        const { lng, lat } = event.lngLat;
        markerRef.current.setLngLat([lng, lat]);
        applyCoords(lng, lat);
      };

      map.on('load', handleLoad);
      map.on('error', handleMapError);
      map.on('click', handleMapClick);

      cleanup = () => {
        cancelled = true;
        window.cancelAnimationFrame(frame);
        observer?.disconnect();
        window.removeEventListener('resize', resize);
        map.off('load', handleLoad);
        map.off('error', handleMapError);
        map.off('click', handleMapClick);
        if (dragTimerRef.current) window.clearTimeout(dragTimerRef.current);
        reverseAbortRef.current?.abort();
        markerRef.current?.remove();
        markerRef.current = null;
        map.remove();
        mapRef.current = null;
        setReady(false);
        setCoords(null);
        setResolved(null);
      };
    }

    initMap();

    return () => {
      cancelled = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Resolving the address once per settled pin: after a click or a drag, never
  // on every pointer move.
  function applyCoords(longitude, latitude) {
    const next = { longitude, latitude };
    // Whatever address was being resolved belongs to the previous pin, so it is
    // cancelled before it can label the new one.
    reverseAbortRef.current?.abort();
    reverseAbortRef.current = null;
    setCoords(next);
    setResolved(null);

    if (dragTimerRef.current) window.clearTimeout(dragTimerRef.current);
    dragTimerRef.current = window.setTimeout(() => resolveAddress(next), 250);
  }

  async function resolveAddress(point) {
    if (!hasMapboxToken) return;
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setResolving(true);
    try {
      const [result] = await reverseGeocode(point.longitude, point.latitude, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted && result) setResolved(result);
    } catch (error) {
      if (error.name !== 'AbortError') {
        setResolved({
          label: `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`,
          name: 'Pinned location',
          placeFormatted: '',
          city: '',
          locality: '',
          latitude: point.latitude,
          longitude: point.longitude,
        });
      }
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  }

  // Debounced autocomplete for the search field. A sequence number as well as
  // an AbortController guard the state: only the newest query may write results.
  useEffect(() => {
    if (!open || !hasMapboxToken) return undefined;
    const query = text.trim();
    if (query.length < 3) {
      setSuggestions([]);
      setSearchError('');
      setSearching(false);
      setActiveIndex(-1);
      return undefined;
    }

    const requestId = searchSeqRef.current + 1;
    searchSeqRef.current = requestId;
    const controller = new AbortController();
    const isCurrent = () =>
      !controller.signal.aborted && searchSeqRef.current === requestId;

    const timer = window.setTimeout(() => {
      setSearching(true);
      forwardGeocode(query, { signal: controller.signal, limit: 5, proximity: coords })
        .then((results) => {
          if (!isCurrent()) return;
          setSuggestions(results);
          setActiveIndex(results.length ? 0 : -1);
        })
        .catch((error) => {
          if (error.name === 'AbortError' || !isCurrent()) return;
          setSuggestions([]);
          setSearchError('Could not load suggestions. You can still pan the map.');
        })
        .finally(() => {
          if (isCurrent()) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose?.();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  function chooseSuggestion(suggestion) {
    setSuggestions([]);
    setText(suggestion.label);
    mapRef.current?.easeTo({
      center: [suggestion.longitude, suggestion.latitude],
      zoom: 15,
      duration: 600,
    });
    markerRef.current?.setLngLat([suggestion.longitude, suggestion.latitude]);
    applyCoords(suggestion.longitude, suggestion.latitude);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (!suggestions.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => {
        const offset = event.key === 'ArrowDown' ? 1 : -1;
        const next = current + offset;
        if (next < 0) return suggestions.length - 1;
        if (next >= suggestions.length) return 0;
        return next;
      });
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const pick = suggestions[activeIndex] || suggestions[0];
      if (pick) chooseSuggestion(pick);
    }
  }

  // A short fade-out before the portal unmounts, so closing feels deliberate
  // instead of the dialog vanishing between frames.
  function requestClose() {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose?.();
    }, 160);
  }

  function handleConfirm() {
    if (!coords) return;
    onConfirm?.({
      latitude: coords.latitude,
      longitude: coords.longitude,
      label: resolved?.label || text || `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      name: resolved?.name || '',
      placeFormatted: resolved?.placeFormatted || '',
      locality: resolved?.locality || '',
      city: resolved?.city || '',
      region: resolved?.region || '',
    });
  }

  if (!open) return null;

  const hasPin = Boolean(coords);

  function handleBackdrop(event) {
    if (event.target === event.currentTarget) requestClose();
  }

  // Rendered into <body> on purpose: the picker is opened from the navbar,
  // whose backdrop-blur makes it the containing block for fixed descendants.
  // Inside that header `fixed inset-0` collapsed to the 64px header box.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={handleBackdrop}
      className={classNames(
        'fixed inset-0 z-[70] flex flex-col bg-pine/60 backdrop-blur-md transition-opacity duration-150 lg:items-center lg:justify-center lg:p-6',
        closing ? 'opacity-0' : 'animate-fade-in'
      )}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={classNames(
          'flex min-h-0 flex-1 flex-col overflow-hidden bg-surface transition duration-150 lg:h-[min(760px,92vh)] lg:max-w-4xl lg:flex-none lg:rounded-3xl lg:border lg:border-line lg:shadow-lift lg:ring-1 lg:ring-pine/10',
          closing ? 'scale-[0.985] opacity-0' : 'animate-scale-in'
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold sm:text-lg">{title}</h2>
            <p className="mt-0.5 hidden text-xs text-ink-soft sm:block">{description}</p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close map picker"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-soft transition hover:bg-canvas hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative border-b border-line px-4 py-3 sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="text"
              value={text}
              placeholder="Search a place or address"
              aria-label="Search a place or address"
              autoComplete="off"
              onChange={(event) => {
                const next = event.target.value;
                setText(next);
                // Suggestions belong to the term that produced them, so they go
                // the instant the term changes — a slow response cannot bring
                // an older query's list back.
                searchSeqRef.current += 1;
                setSuggestions([]);
                setSearchError('');
                setActiveIndex(-1);
                setSearching(next.trim().length >= 3);
              }}
              onKeyDown={handleKeyDown}
              className="input h-11 pl-9"
            />
            {searching ? (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-soft" />
            ) : null}
          </div>

          {suggestions.length ? (
            <ul className="absolute left-4 right-4 top-[calc(100%-6px)] z-10 max-h-56 overflow-y-auto rounded-2xl border border-line bg-surface p-1 shadow-lift sm:left-5 sm:right-5">
              {suggestions.map((suggestion, index) => (
                <li key={suggestion.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => chooseSuggestion(suggestion)}
                    className={classNames(
                      'flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left transition',
                      activeIndex === index ? 'bg-canvas' : 'hover:bg-canvas'
                    )}
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-soft" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{suggestion.name}</span>
                      <span className="block truncate text-xs text-ink-soft">
                        {suggestion.placeFormatted || suggestion.label}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {searchError ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-error">
              <AlertCircle className="h-3.5 w-3.5" /> {searchError}
            </p>
          ) : null}
        </div>

        <div className="relative min-h-[240px] flex-1 bg-canvas">
          <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

          {mapError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas px-6 text-center">
              <AlertCircle className="h-6 w-6 text-error" />
              <p className="max-w-sm text-sm font-medium text-ink">{mapError}</p>
            </div>
          ) : null}

          {!ready && !mapError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas">
              <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
              <p className="text-xs text-ink-soft">Loading the map…</p>
            </div>
          ) : null}

          {ready && !mapError ? (
            <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-surface/90 px-3 py-1 text-[11px] font-medium text-ink-soft shadow-sm backdrop-blur">
              Click the map or drag the pin
            </p>
          ) : null}
        </div>

        <div className="border-t border-line px-4 py-3.5 sm:px-5">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-lime-dark" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {resolving
                  ? 'Resolving address…'
                  : resolved?.label ||
                    (hasPin
                      ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                      : 'No location selected yet')}
              </p>
              {resolved?.placeFormatted ? (
                <p className="mt-0.5 truncate text-xs text-ink-soft">{resolved.placeFormatted}</p>
              ) : null}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn-secondary flex-1" onClick={requestClose}>
              Cancel
            </button>
            <Button
              type="button"
              variant="accent"
              className="flex-1"
              onClick={handleConfirm}
              disabled={!hasPin || resolving}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

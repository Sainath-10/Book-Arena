import { isValidCoordinatePair } from './coordinates.js';

// The one supported "best match" ordering understood by the API.
export const DISCOVERY_SORT_DEFAULT = 'recommended';

const STORAGE_KEY = 'bookarena-search-origin';
const LOCATION_EVENT = 'bookarena:location-changed';

function notifyLocationChange() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(LOCATION_EVENT));
}

/**
 * Lets the navbar and search surfaces stay in sync without a global store.
 * Returns an unsubscribe function so effects can clean up.
 */
export function onLocationChange(handler) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(LOCATION_EVENT, handler);
  return () => window.removeEventListener(LOCATION_EVENT, handler);
}

export function isValidSearchLocation(location) {
  return Boolean(
    location &&
      location.label &&
      isValidCoordinatePair(location.latitude, location.longitude)
  );
}

export function readStoredLocation() {
  if (typeof window === 'undefined') return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    return isValidSearchLocation(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function storeLocation(location) {
  if (typeof window === 'undefined') return;
  if (!isValidSearchLocation(location)) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      label: location.label,
      name: location.name || '',
      placeFormatted: location.placeFormatted || '',
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      city: location.city || '',
      locality: location.locality || '',
      region: location.region || '',
    })
  );
  notifyLocationChange();
}

export function clearStoredLocation() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
  notifyLocationChange();
}

export function locationFromParams(searchParams) {
  const latitude = searchParams.get('lat');
  const longitude = searchParams.get('lng');
  const label = searchParams.get('place');

  if (!label || !isValidCoordinatePair(latitude, longitude)) return null;

  return {
    label,
    latitude: Number(latitude),
    longitude: Number(longitude),
  };
}

export function applyLocationToParams(params, location) {
  if (!isValidSearchLocation(location)) {
    params.delete('lat');
    params.delete('lng');
    params.delete('place');
    return params;
  }

  params.set('lat', String(location.latitude));
  params.set('lng', String(location.longitude));
  params.set('place', location.label);
  return params;
}

export function discoveryPath(location, extra = {}) {
  const params = new URLSearchParams();
  Object.entries(extra).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  applyLocationToParams(params, location);
  const query = params.toString();
  return `/facilities${query ? `?${query}` : ''}`;
}

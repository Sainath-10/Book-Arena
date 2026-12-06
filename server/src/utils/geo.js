import AppError from './AppError.js';

const EARTH_RADIUS_KM = 6371;

function isValidLatitude(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= -90 && number <= 90;
}

function isValidLongitude(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= -180 && number <= 180;
}

/**
 * Validates a GeoJSON [longitude, latitude] pair. Anything that is not a usable
 * point returns null, so callers never fall back to treating 0,0 as a location.
 */
export function parseCoordinates(location) {
  const coordinates = location?.coordinates;

  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;

  const [longitude, latitude] = coordinates.map(Number);

  if (!isValidLatitude(latitude) || !isValidLongitude(longitude)) return null;

  return { latitude, longitude };
}

/**
 * Reads and validates an optional search origin from the query string.
 * Both lat and lng must be supplied together; otherwise the request fails
 * with a clear 400 instead of silently ignoring one coordinate.
 */
export function parseOrigin(query) {
  const hasLat = query?.lat !== undefined && query?.lat !== '';
  const hasLng = query?.lng !== undefined && query?.lng !== '';

  if (!hasLat && !hasLng) return null;

  if (!hasLat || !hasLng) {
    throw new AppError(
      'Provide both lat and lng to search from a location',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (!isValidLatitude(query.lat) || !isValidLongitude(query.lng)) {
    throw new AppError(
      'lat must be between -90 and 90 and lng between -180 and 180',
      400,
      'VALIDATION_ERROR'
    );
  }

  return {
    latitude: Number(query.lat),
    longitude: Number(query.lng),
  };
}

/**
 * Great-circle distance in kilometres between two { latitude, longitude }
 * points. This is straight-line distance, not driving distance.
 */
export function haversineKm(from, to) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(to.latitude - from.latitude);
  const deltaLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export function roundDistance(km) {
  return Math.round(km * 100) / 100;
}

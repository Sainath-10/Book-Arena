import { isValidCoordinatePair } from './coordinates.js';

/**
 * Google Maps link for a venue's own pinned coordinates. The customer's
 * selected location is never used. When a venue has no confirmed pin, its saved
 * address is used as the destination instead of inventing coordinates; a venue
 * with neither gets no link at all.
 */
function addressQuery(address = {}) {
  return [address.line1, address.area, address.city, address.state, address.pincode]
    .filter(Boolean)
    .join(', ');
}

export function googleMapsUrl({ coordinates, address } = {}) {
  const hasCoordinates =
    Array.isArray(coordinates) &&
    coordinates.length === 2 &&
    isValidCoordinatePair(coordinates[1], coordinates[0]);

  let destination = '';

  if (hasCoordinates) {
    const [longitude, latitude] = coordinates.map(Number);
    destination = `${latitude},${longitude}`;
  } else {
    destination = addressQuery(address);
  }

  if (!destination) return '';

  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    destination
  )}`;
}

// Mapbox Geocoding v6 is used for location search and for resolving the address
// of a dropped pin. The token is the public browser token (`pk.*`); never put a
// secret token in the client.
export const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';

const SEARCH_TYPES = 'address,street,neighborhood,locality,place,district,postcode,region';
const ENDPOINT = 'https://api.mapbox.com/search/geocode/v6';

export const hasMapboxToken = Boolean(MAPBOX_TOKEN);

// Geocoding calls are metered, so identical lookups are reused for the session.
// This is an in-memory cache only: nothing is written to storage or the server.
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_LIMIT = 80;
const cache = new Map();

function cacheKey(path, query) {
  // `query` is a URLSearchParams: JSON.stringify() on it yields "{}", which
  // would give every request of a path the same key and hand one search's
  // results to the next. Copy it and build a real query string instead.
  const params = new URLSearchParams(query);
  params.delete('access_token');
  return `${path}:${params.toString()}`;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function buildLabel(properties, fallbackName) {
  if (properties.full_address) return properties.full_address;
  return [fallbackName, properties.place_formatted].filter(Boolean).join(', ');
}

/**
 * Mapbox returns slightly different shapes for forward and reverse lookups.
 * Normalising here keeps the UI components simple.
 */
function normaliseFeature(feature) {
  const properties = feature?.properties || {};
  const context = properties.context || {};
  const geometryCoordinates = feature?.geometry?.coordinates || [];
  const propertyCoordinates = properties.coordinates || {};

  const longitude = numberOrNull(
    propertyCoordinates.longitude ?? geometryCoordinates[0]
  );
  const latitude = numberOrNull(
    propertyCoordinates.latitude ?? geometryCoordinates[1]
  );

  if (latitude === null || longitude === null) return null;

  const locality =
    context.locality?.name ||
    context.neighborhood?.name ||
    context.district?.name ||
    '';
  const city = context.place?.name || '';
  const name = properties.name || properties.name_preferred || locality || city;

  if (!name) return null;

  return {
    id: properties.mapbox_id || `${longitude},${latitude}`,
    name,
    label: buildLabel(properties, name),
    placeFormatted: properties.place_formatted || '',
    latitude,
    longitude,
    locality,
    city,
    region: context.region?.name || '',
    country: context.country?.name || '',
    featureType: properties.feature_type || '',
  };
}

async function request(path, params, signal) {
  if (!MAPBOX_TOKEN) {
    throw new Error('Location search is not configured.');
  }

  const query = new URLSearchParams({
    access_token: MAPBOX_TOKEN,
    language: 'en',
    ...params,
  });
  const key = cacheKey(path, query);
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  if (cached) cache.delete(key);

  const response = await fetch(`${ENDPOINT}/${path}?${query.toString()}`, {
    signal,
  });

  if (!response.ok) {
    throw new Error('Could not load location suggestions.');
  }

  const payload = await response.json();
  const results = (payload.features || []).map(normaliseFeature).filter(Boolean);

  cache.set(key, { value: results, expiresAt: Date.now() + CACHE_TTL_MS });
  if (cache.size > CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }

  return results;
}

function normalizeText(value) {
  return String(value || '').toLowerCase();
}

// A named place or locality is a better match than some road that happens to
// share the words, so "Hitech City, Hyderabad" outranks a Mancherial street.
const TYPE_BONUS = {
  place: 9,
  locality: 9,
  neighborhood: 7,
  district: 5,
  region: 3,
  postcode: 2,
  address: 1,
  street: 0,
};

function scoreResult(result, tokens, normalizedQuery) {
  const haystack = normalizeText(
    [result.name, result.label, result.placeFormatted, result.locality, result.city, result.region]
      .filter(Boolean)
      .join(' ')
  );
  const name = normalizeText(result.name);

  let matched = 0;
  let score = TYPE_BONUS[result.featureType] ?? 0;

  // The whole query appearing in the name is the strongest signal.
  if (normalizedQuery && name.includes(normalizedQuery)) score += 12;

  for (const token of tokens) {
    if (haystack.includes(token)) {
      matched += 1;
      score += token.length * 2;
      if (name.startsWith(token)) score += 6;
      continue;
    }

    const stem = token.slice(0, Math.min(4, token.length));
    if (stem.length >= 3 && haystack.includes(stem)) {
      matched += 1;
      score += stem.length;
    }
  }

  return { matched, score };
}

function rankResults(results, search) {
  const normalizedQuery = normalizeText(search).trim();
  const tokens = normalizedQuery.split(/[\s,]+/).filter(Boolean);

  if (tokens.length === 0) return results;

  const required = tokens.length === 1 ? 1 : Math.ceil(tokens.length / 2);

  return results
    .map((result, index) => ({
      result,
      index,
      ...scoreResult(result, tokens, normalizedQuery),
    }))
    .filter((row) => row.matched >= required)
    .sort(
      (first, second) =>
        second.matched - first.matched ||
        second.score - first.score ||
        first.index - second.index
    )
    .map((row) => row.result);
}

export async function forwardGeocode(search, { signal, proximity, limit = 6 } = {}) {
  const params = {
    q: search.trim(),
    autocomplete: 'true',
    country: 'in',
    types: SEARCH_TYPES,
    // Ask for a few extra rows so filtering can still fill the list.
    limit: String(Math.min(limit + 3, 10)),
  };

  if (proximity) {
    params.proximity = `${proximity.longitude},${proximity.latitude}`;
  }

  const results = await request('forward', params, signal);
  return rankResults(results, search).slice(0, limit);
}

/**
 * Resolves a readable address for coordinates the user just picked. Called only
 * after a pin is dropped or a drag finishes, never continuously while moving.
 */
export function reverseGeocode(longitude, latitude, { signal } = {}) {
  return request(
    'reverse',
    {
      // Five decimals (~1 m) keeps lookups cacheable without losing accuracy.
      longitude: Number(longitude).toFixed(5),
      latitude: Number(latitude).toFixed(5),
      types: SEARCH_TYPES,
      limit: '1',
    },
    signal
  );
}

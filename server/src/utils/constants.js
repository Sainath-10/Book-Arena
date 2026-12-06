// Application roles. Host accounts list and manage facilities.
export const HOST_ROLE = 'host';

export const ROLES = ['customer', HOST_ROLE, 'admin'];

/**
 * Alternate role values accepted from older records or clients. They are
 * normalised on read and write, so no authorisation check uses an alias
 * directly.
 */
const LEGACY_ROLE_ALIASES = Object.freeze({ owner: HOST_ROLE });

export function normalizeRole(role) {
  return LEGACY_ROLE_ALIASES[role] || role;
}

/**
 * A Mongo query value that matches the canonical role and any alias that
 * normalises to it. Used by admin filtering and counting.
 */
export function roleQuery(role) {
  const normalized = normalizeRole(role);
  const legacy = Object.keys(LEGACY_ROLE_ALIASES).filter(
    (alias) => LEGACY_ROLE_ALIASES[alias] === normalized
  );

  return legacy.length ? { $in: [normalized, ...legacy] } : normalized;
}

export const SPORTS = [
  'football',
  'cricket',
  'box_cricket',
  'badminton',
  'basketball',
  'tennis',
  'pickleball',
  'padel',
  'volleyball',
  'table_tennis',
];

export const AMENITIES = [
  'parking',
  'floodlights',
  'drinking_water',
  'washroom',
  'changing_room',
  'showers',
  'seating',
  'cafeteria',
  'first_aid',
  'equipment_rental',
  'air_conditioning',
  'cctv',
];

export const FACILITY_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'suspended',
];

export const BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'cancelled',
  'expired',
];

export const ENVIRONMENTS = ['indoor', 'outdoor'];

export const SLOT_DURATIONS = [30, 60, 90, 120];

export const SLOT_KEY_MINUTES = 30;

export const MAX_COURT_PRICE_PAISE = 20000 * 100;


// The single authoritative hold duration. Every backend expiry calculation and
// the frontend countdown derive from this five-minute value.
const BOOKING_HOLD_SECONDS = 5 * 60;
export const BOOKING_HOLD_MS = BOOKING_HOLD_SECONDS * 1000;
export const BOOKING_EXPIRY_SWEEP_MS = 60 * 1000;

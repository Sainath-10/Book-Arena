const IST_TIME_ZONE = 'Asia/Kolkata';

export function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

export function formatMoney(paise = 0) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(paise || 0) / 100);
}

export function formatDate(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

export function formatTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function formatDateTime(value) {
  if (!value) return '';
  return `${formatDate(value)} · ${formatTime(value)}`;
}

export function formatDuration(minutes = 0) {
  const value = Number(minutes);
  if (value < 60) return `${value} min`;
  if (value % 60 === 0) return `${value / 60} hr`;
  return `${Math.floor(value / 60)} hr ${value % 60} min`;
}

export function formatDistanceKm(distanceKm) {
  const value = Number(distanceKm);
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(value)) {
    return '';
  }
  if (value < 1) {
    return `${Math.max(0, Math.round(value * 1000))} m`;
  }
  // One decimal under 10 km, whole kilometres above, so cards stay scannable.
  return value < 10 ? `${value.toFixed(1)} km` : `${Math.round(value)} km`;
}

export function toPaise(rupees) {
  return Math.round(Number(rupees || 0) * 100);
}

export function toRupees(paise) {
  return Number(paise || 0) / 100;
}

export function todayIso() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDaysIso(dateStr, days) {
  const date = new Date(`${dateStr}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function maxBookingDate() {
  return addDaysIso(todayIso(), 30);
}

export function initials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function getApiErrorMessage(error) {
  if (error?.errors && typeof error.errors === 'object') {
    const first = Object.values(error.errors)[0];
    if (typeof first === 'string') return first;
  }
  return error?.message || 'Something went wrong. Please try again.';
}

export function countdownLabel(expiresAt) {
  if (!expiresAt) return '';
  const remaining = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const totalSeconds = Math.floor(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function mapboxStaticUrl(lng, lat, token, width = 900, height = 420) {
  if (!token || lng === undefined || lat === undefined) return '';
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-s+0E1F17(${lng},${lat})/${lng},${lat},13,0/${width}x${height}?access_token=${token}`;
}

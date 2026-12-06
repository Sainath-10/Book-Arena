import { SLOT_KEY_MINUTES } from './constants.js';

const IST_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET = '+05:30';
const MINUTE_MS = 60 * 1000;

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T12:00:00${IST_OFFSET}`);
  return !Number.isNaN(date.getTime());
}

export function getIstDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addDaysToDateString(dateStr, days) {
  const date = new Date(`${dateStr}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function parseIstDateTime(dateStr, timeStr) {
  const date = new Date(`${dateStr}T${timeStr}:00${IST_OFFSET}`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date/time: ${dateStr} ${timeStr}`);
  }
  return date;
}

export function istDayOfWeek(dateStr) {
  return new Date(`${dateStr}T12:00:00${IST_OFFSET}`).getDay();
}

function formatIstTime(value) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function isAlignedTo30Minutes(value) {
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCMinutes() % SLOT_KEY_MINUTES === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

export function isWithinBookingWindow(dateStr, days = 30) {
  const today = getIstDateString();
  const lastAllowed = addDaysToDateString(today, days);
  return dateStr >= today && dateStr <= lastAllowed;
}

export function getIstDayBounds(dateStr) {
  const start = parseIstDateTime(dateStr, '00:00');
  return {
    start,
    end: new Date(start.getTime() + 24 * 60 * MINUTE_MS),
  };
}

export function generateSlots({
  dateStr,
  openingTime,
  closingTime,
  slotDurationMinutes,
  pricePerSlotPaise,
}) {
  const start = parseIstDateTime(dateStr, openingTime);
  const close = parseIstDateTime(dateStr, closingTime);
  const step = Number(slotDurationMinutes) * MINUTE_MS;
  const slots = [];

  for (let cursor = start.getTime(); cursor + step <= close.getTime(); cursor += step) {
    const startAt = new Date(cursor);
    const endAt = new Date(cursor + step);
    slots.push({
      startAt,
      endAt,
      label: `${formatIstTime(startAt)} – ${formatIstTime(endAt)}`,
      pricePaise: Number(pricePerSlotPaise),
      durationMinutes: Number(slotDurationMinutes),
    });
  }

  return slots;
}

export function generateOccupancyKeys(startAt, endAt) {
  const keys = [];
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  const step = SLOT_KEY_MINUTES * MINUTE_MS;

  for (let cursor = start; cursor < end; cursor += step) {
    keys.push(new Date(cursor).toISOString());
  }

  return keys;
}

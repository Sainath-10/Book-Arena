import AppError from './AppError.js';

export function requireFields(body, fields) {
  const missing = fields.filter((field) => {
    const value = body?.[field];
    return value === undefined || value === null || value === '';
  });

  if (missing.length > 0) {
    throw new AppError(
      `Missing required field${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      Object.fromEntries(missing.map((field) => [field, 'This field is required']))
    );
  }
}

/**
 * Masks all but the last four digits. Facility hosts see a masked phone for
 * bookings that are not confirmed yet.
 */
export function maskPhone(phone = '') {
  if (!phone) return '';
  if (phone.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

export function isValidEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

export function isValidUsername(value) {
  return typeof value === 'string' && USERNAME_PATTERN.test(value.trim());
}

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

/**
 * Accepts Indian mobile numbers with an optional +91 or leading 0 and stores
 * them consistently as +91XXXXXXXXXX. No OTP/SMS is involved.
 */
export function normalizePhone(value) {
  const digits = String(value || '')
    .trim()
    .replace(/[\s-]/g, '')
    .replace(/^\+91/, '')
    .replace(/^0/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

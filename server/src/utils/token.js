import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';

// Hard ceiling for an access token, whatever the environment asks for. A leaked
// access token is only useful for as long as it lives, and the refresh session
// can always mint a new one.
const MAX_ACCESS_TTL_MS = 60 * 60 * 1000;

const UNIT_MS = { ms: 1, s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };

/** Parses `15m`, `900s`, `1h`, `7d` or a plain number of milliseconds. */
function parseDurationToMs(value, fallbackMs) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  const match = String(value || '')
    .trim()
    .match(/^(\d+)\s*(ms|s|m|h|d)?$/i);

  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = (match[2] || 'ms').toLowerCase();
  return amount * UNIT_MS[unit];
}

export const ACCESS_TOKEN_TTL_MS = Math.min(
  parseDurationToMs(env.accessTokenTtl, 15 * 60 * 1000),
  MAX_ACCESS_TTL_MS
);

/**
 * Identity and role travel in the token so protected routes can reject a
 * request before touching the database, but the middleware always re-reads the
 * user: a token can outlive a role change or a deactivated account.
 */
export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      userId: user._id.toString(),
      role: user.role,
      type: 'access',
    },
    env.jwtSecret,
    {
      expiresIn: Math.floor(ACCESS_TOKEN_TTL_MS / 1000),
      jwtid: randomUUID(),
    }
  );
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtSecret);

  // Only access tokens are accepted here; a refresh token (which is opaque, not
  // a JWT) or any other signed payload must never authenticate a request.
  if (payload.type !== 'access') {
    throw new jwt.JsonWebTokenError('Unexpected token type');
  }

  return payload;
}

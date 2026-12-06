import { env } from '../config/env.js';
import { ACCESS_TOKEN_TTL_MS } from './token.js';
import { REFRESH_TTL_MS } from '../services/session.service.js';

// Access tokens live in an httpOnly cookie as well: the browser never exposes
// them to JavaScript, so an XSS bug cannot read a bearer token out of storage.
export const ACCESS_COOKIE = 'ba_access';

// Scoped to the auth endpoints so it is not attached to every API call.
export const REFRESH_COOKIE = 'ba_refresh';

// The pre-refresh-session cookie. Still cleared so existing browsers do not keep
// sending a token nothing reads.
const LEGACY_AUTH_COOKIE = 'token';

function baseOptions() {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
  };
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  if (accessToken) {
    res.cookie(ACCESS_COOKIE, accessToken, {
      ...baseOptions(),
      path: '/',
      maxAge: ACCESS_TOKEN_TTL_MS,
    });
  }

  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...baseOptions(),
      path: '/api/auth',
      maxAge: REFRESH_TTL_MS,
    });
  }

  res.clearCookie(LEGACY_AUTH_COOKIE, { path: '/' });
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { ...baseOptions(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseOptions(), path: '/api/auth' });
  res.clearCookie(LEGACY_AUTH_COOKIE, { path: '/' });
}

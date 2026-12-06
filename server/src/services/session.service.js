import crypto from 'node:crypto';
import Session from '../models/Session.js';
import AppError from '../utils/AppError.js';
import { env } from '../config/env.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Refresh session lifetime in milliseconds (configurable, defaults to 7 days). */
export const REFRESH_TTL_MS = Math.max(1, Number(env.refreshTokenDays) || 7) * DAY_MS;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

function sessionMeta(meta = {}) {
  return {
    userAgent: String(meta.userAgent || '').slice(0, 255),
    ip: String(meta.ip || '').slice(0, 64),
  };
}

/**
 * Starts a brand-new session family. Returns the raw token exactly once; only
 * the hash is persisted.
 */
export async function createSession(userId, meta = {}) {
  const token = generateRefreshToken();
  const now = new Date();

  const session = await Session.create({
    user: userId,
    tokenHash: hashToken(token),
    familyId: crypto.randomUUID(),
    expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
    lastUsedAt: now,
    ...sessionMeta(meta),
  });

  return { token, session };
}

/**
 * Validates a refresh token and rotates it.
 *
 * - Unknown token that matches a `previousTokenHash` means a rotated token was
 *   replayed, so the whole family is revoked.
 * - Revoked or expired sessions are rejected without issuing anything.
 * - A valid token is replaced in place: the old value becomes
 *   `previousTokenHash`, so it can never be used twice.
 */
export async function rotateSession(rawToken, meta = {}) {
  if (!rawToken) {
    throw new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  const tokenHash = hashToken(rawToken);
  const session = await Session.findOne({ tokenHash });

  if (!session) {
    const replayed = await Session.findOne({ previousTokenHash: tokenHash });
    if (replayed) {
      await Session.updateMany(
        { familyId: replayed.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      throw new AppError(
        'Your session was ended for security reasons. Please log in again.',
        401,
        'SESSION_REVOKED'
      );
    }

    throw new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  if (session.revokedAt) {
    throw new AppError(
      'Your session was ended for security reasons. Please log in again.',
      401,
      'SESSION_REVOKED'
    );
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    session.revokedAt = new Date();
    await session.save();
    throw new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  const token = generateRefreshToken();
  const now = new Date();
  const info = sessionMeta(meta);

  session.previousTokenHash = session.tokenHash;
  session.tokenHash = hashToken(token);
  session.lastUsedAt = now;
  session.expiresAt = new Date(now.getTime() + REFRESH_TTL_MS);
  if (info.userAgent) session.userAgent = info.userAgent;
  if (info.ip) session.ip = info.ip;

  await session.save();

  return { token, session };
}

/** Revokes the session that owns this refresh token, if it is still active. */
export async function revokeSession(rawToken) {
  if (!rawToken) return false;

  const result = await Session.updateOne(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  return (result.modifiedCount || 0) > 0;
}

/** Revokes every active session for a user (logout everywhere). */
export async function revokeAllSessions(userId) {
  if (!userId) return 0;

  const result = await Session.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  return result.modifiedCount || 0;
}

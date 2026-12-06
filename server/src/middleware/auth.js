import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { ACCESS_COOKIE } from '../utils/cookies.js';
import { normalizeRole } from '../utils/constants.js';
import { verifyAccessToken } from '../utils/token.js';

/**
 * Authenticates a request from the httpOnly access cookie.
 *
 * The JWT is verified (signature, expiry, audience-free but typed) and the user
 * is then re-read from the database, so a deactivated account or a changed role
 * takes effect immediately instead of waiting for the token to expire.
 */
export const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE];

  if (!token) {
    throw new AppError('Please log in to continue', 401, 'AUTH_REQUIRED');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  const user = await User.findById(payload.sub || payload.userId);

  if (!user) {
    throw new AppError('Account not found', 401, 'AUTH_REQUIRED');
  }

  if (!user.isActive) {
    throw new AppError('This account has been disabled', 403, 'ACCOUNT_DISABLED');
  }

  // Legacy accounts get their username on the first authenticated request.
  // Accounts that already have one take the no-write fast path.
  await user.ensureUsername();

  // `user.role` is already normalised by the schema getter; normalising here
  // too keeps any unexpected session value out of role comparisons.
  req.auth = {
    userId: user._id.toString(),
    role: normalizeRole(user.role),
    tokenId: payload.jti,
  };
  req.user = user;
  return next();
});

/**
 * Reusable role gate. Always mounted after `protect`, and deliberately never
 * trusts a role supplied by the client: `req.user.role` comes from the database.
 */
export function allowRoles(...roles) {
  return function roleMiddleware(req, res, next) {
    if (!req.user) {
      return next(new AppError('Please log in to continue', 401, 'AUTH_REQUIRED'));
    }

    if (!roles.includes(normalizeRole(req.user.role))) {
      return next(
        new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN')
      );
    }

    return next();
  };
}

import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from '../utils/cookies.js';
import { signAccessToken } from '../utils/token.js';
import { HOST_ROLE, normalizeRole } from '../utils/constants.js';
import {
  createSession,
  revokeAllSessions,
  revokeSession,
  rotateSession,
} from '../services/session.service.js';
import {
  isValidEmail,
  isValidUsername,
  normalizePhone,
  normalizeUsername,
  requireFields,
} from '../utils/validation.js';

function requestMeta(req) {
  return {
    userAgent: req.get('user-agent') || '',
    ip: req.ip || '',
  };
}

/** Issues an access token + a brand-new refresh session and sets both cookies. */
async function startSession(req, res, user) {
  const { token } = await createSession(user._id, requestMeta(req));
  setAuthCookies(res, {
    accessToken: signAccessToken(user),
    refreshToken: token,
  });
}

export const register = asyncHandler(async (req, res) => {
  const { name, username, email, phone, password, role = 'customer' } = req.body || {};

  requireFields({ name, username, email, phone, password }, [
    'name',
    'username',
    'email',
    'phone',
    'password',
  ]);

  if (!isValidUsername(username)) {
    throw new AppError(
      'Username must be 3–20 characters using letters, numbers or underscores',
      400,
      'VALIDATION_ERROR',
      { username: 'Use 3–20 letters, numbers or underscores' }
    );
  }

  if (!isValidEmail(email)) {
    throw new AppError('Enter a valid email address', 400, 'VALIDATION_ERROR', {
      email: 'Enter a valid email address',
    });
  }

  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) {
    throw new AppError('Enter a valid Indian phone number', 400, 'VALIDATION_ERROR', {
      phone: 'Enter a 10-digit Indian mobile number',
    });
  }

  if (String(password).length < 8 || String(password).length > 72) {
    throw new AppError(
      'Password must be between 8 and 72 characters',
      400,
      'VALIDATION_ERROR',
      { password: 'Password must be between 8 and 72 characters' }
    );
  }

  // Accept the `owner` alias from older clients and persist the canonical
  // host role.
  const accountRole = normalizeRole(role);

  if (!['customer', HOST_ROLE].includes(accountRole)) {
    throw new AppError(
      'Public registration supports only customer or host accounts',
      400,
      'VALIDATION_ERROR',
      { role: 'Choose customer or host' }
    );
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const normalized = normalizeUsername(username);

  const [emailTaken, usernameTaken] = await Promise.all([
    User.findOne({ email: normalizedEmail }).select('_id'),
    User.findOne({ normalizedUsername: normalized }).select('_id'),
  ]);

  if (emailTaken) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS', {
      email: 'An account with this email already exists',
    });
  }

  if (usernameTaken) {
    throw new AppError('That username is already taken', 409, 'USERNAME_EXISTS', {
      username: 'That username is already taken',
    });
  }

  let user;
  try {
    user = await User.create({
      name: String(name).trim(),
      username: String(username).trim(),
      normalizedUsername: normalized,
      email: normalizedEmail,
      phone: normalizedPhone,
      password,
      role: accountRole,
    });
  } catch (error) {
    // Race-safe fallback for the unique indexes.
    if (error?.code === 11000) {
      const field = error.keyPattern?.normalizedUsername ? 'username' : 'email';
      throw new AppError(
        field === 'username'
          ? 'That username is already taken'
          : 'An account with this email already exists',
        409,
        field === 'username' ? 'USERNAME_EXISTS' : 'EMAIL_EXISTS',
        {
          [field]:
            field === 'username'
              ? 'That username is already taken'
              : 'An account with this email already exists',
        }
      );
    }
    throw error;
  }

  await startSession(req, res, user);

  res.status(201).json({ data: { user } });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  requireFields({ email, password }, ['email', 'password']);

  const user = await User.findOne({
    email: String(email).toLowerCase().trim(),
  }).select('+password');

  // One generic message: never reveal whether the email exists.
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Email or password is incorrect', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('This account has been disabled', 403, 'ACCOUNT_DISABLED');
  }

  await user.ensureUsername();
  await startSession(req, res, user);

  res.json({ data: { user } });
});

/**
 * Rotates the refresh token and mints a new access token. The rotated cookie is
 * set before the body is written, so a failed rotation never leaves the browser
 * authenticated with a token the server has already replaced.
 */
export const refresh = asyncHandler(async (req, res) => {
  const rotated = await rotateSession(req.cookies?.[REFRESH_COOKIE], requestMeta(req));

  const user = await User.findById(rotated.session.user);

  if (!user || !user.isActive) {
    await revokeSession(rotated.token);
    clearAuthCookies(res);
    throw new AppError('Your session has expired. Please log in again.', 401, 'AUTH_REQUIRED');
  }

  await user.ensureUsername();

  setAuthCookies(res, {
    accessToken: signAccessToken(user),
    refreshToken: rotated.token,
  });

  res.json({ data: { user } });
});

export const logout = asyncHandler(async (req, res) => {
  // Revoking the server-side session is what actually ends access: the refresh
  // token cannot be exchanged again even if the cookie were replayed.
  await revokeSession(req.cookies?.[REFRESH_COOKIE]);
  clearAuthCookies(res);
  res.status(204).send();
});

export const logoutAll = asyncHandler(async (req, res) => {
  await revokeAllSessions(req.user._id);
  clearAuthCookies(res);
  res.status(204).send();
});

export const me = asyncHandler(async (req, res) => {
  res.json({ data: { user: req.user } });
});

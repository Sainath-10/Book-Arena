import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  isValidUsername,
  normalizePhone,
  normalizeUsername,
} from '../utils/validation.js';

export const updateMe = asyncHandler(async (req, res) => {
  const { name, username, phone, avatar } = req.body || {};
  const user = await User.findById(req.user._id);

  if (!user) {
    throw new AppError('Account not found', 404, 'NOT_FOUND');
  }

  if (name !== undefined) {
    if (String(name).trim().length < 2) {
      throw new AppError('Name must be at least 2 characters', 400, 'VALIDATION_ERROR', {
        name: 'Name must be at least 2 characters',
      });
    }
    user.name = String(name).trim();
  }

  if (username !== undefined) {
    const candidate = String(username).trim();

    if (!isValidUsername(candidate)) {
      throw new AppError(
        'Username must be 3–20 characters using letters, numbers or underscores',
        400,
        'VALIDATION_ERROR',
        { username: 'Use 3–20 letters, numbers or underscores' }
      );
    }

    const normalized = normalizeUsername(candidate);
    const taken = await User.findOne({
      normalizedUsername: normalized,
      _id: { $ne: user._id },
    }).select('_id');

    if (taken) {
      throw new AppError('That username is already taken', 409, 'USERNAME_EXISTS', {
        username: 'That username is already taken',
      });
    }

    user.username = candidate;
    user.normalizedUsername = normalized;
  }

  if (phone !== undefined) {
    const normalizedPhone = normalizePhone(phone);
    if (phone !== '' && !normalizedPhone) {
      throw new AppError('Enter a valid Indian phone number', 400, 'VALIDATION_ERROR', {
        phone: 'Enter a 10-digit Indian mobile number',
      });
    }
    user.phone = normalizedPhone || '';
  }

  if (avatar !== undefined) {
    if (avatar && typeof avatar === 'object') {
      user.avatar = {
        url: String(avatar.url || ''),
        publicId: String(avatar.publicId || ''),
      };
    } else if (typeof avatar === 'string' && avatar.trim()) {
      user.avatar = { url: avatar.trim(), publicId: '' };
    } else {
      user.avatar = undefined;
    }
  }

  try {
    await user.save();
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.normalizedUsername) {
      throw new AppError('That username is already taken', 409, 'USERNAME_EXISTS', {
        username: 'That username is already taken',
      });
    }
    throw error;
  }

  await user.ensureUsername();

  res.json({ data: { user } });
});

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES, normalizeRole } from '../utils/constants.js';
import { escapeRegex, normalizeUsername } from '../utils/validation.js';

const USERNAME_MAX_LENGTH = 20;
const USERNAME_MIN_LENGTH = 3;
const MAX_USERNAME_ATTEMPTS = 25;

const avatarSchema = new mongoose.Schema(
  {
    url: { type: String, default: '' },
    publicId: { type: String, default: '' },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name must be at most 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'customer',
      // Normalise aliases on read so API responses and route guards only see
      // the canonical role. Only a getter is used: a setter would also rewrite
      // query values, which would hide stored aliases from admin filters.
      get: normalizeRole,
    },
    // Optional so accounts without a username remain valid; registration
    // always supplies one.
    username: {
      type: String,
      trim: true,
      default: '',
      maxlength: [20, 'Username must be at most 20 characters'],
      match: [/^[a-zA-Z0-9_]*$/, 'Use letters, numbers and underscores only'],
    },
    normalizedUsername: {
      type: String,
      trim: true,
      default: '',
      lowercase: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      // Accepts both the normalised +91 form and 10-digit numbers.
      match: [/^$|^(?:\+91)?[6-9]\d{9}$/, 'Enter a valid Indian phone number'],
    },
    avatar: {
      type: avatarSchema,
      default: undefined,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Normalise role aliases before validation so a stored alias can still be
// saved without failing the enum.
userSchema.pre('validate', function normalizeLegacyRole(next) {
  this.role = normalizeRole(this.role);
  next();
});

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

function baseUsername(user) {
  const source = String(user.email || user.name || '')
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (source.length >= USERNAME_MIN_LENGTH) {
    return source.slice(0, USERNAME_MAX_LENGTH);
  }

  return `player_${String(user._id).slice(-6)}`;
}

function usernameCandidate(base, attempt) {
  if (attempt === 0) return base;

  const suffix = `_${attempt}`;
  return `${base.slice(0, USERNAME_MAX_LENGTH - suffix.length)}${suffix}`;
}

function copyUsername(target, source) {
  target.username = source.username || '';
  target.normalizedUsername = source.normalizedUsername || '';
  return target;
}

/**
 * Gives a legacy account a username only when one is needed. The conditional
 * update and unique index make this safe when two requests (or two accounts with
 * the same derived base) race: an existing username is never overwritten, and a
 * duplicate-index failure simply moves on to the next suffix.
 */
userSchema.methods.ensureUsername = async function ensureUsername() {
  if (this.username && this.normalizedUsername) return this;

  const UserModel = this.constructor;
  const userId = this._id;

  if (this.username) {
    const normalized = normalizeUsername(this.username);
    if (!normalized) return this;

    try {
      const updated = await UserModel.findOneAndUpdate(
        {
          _id: userId,
          username: this.username,
          $or: [
            { normalizedUsername: { $exists: false } },
            { normalizedUsername: '' },
            { normalizedUsername: null },
          ],
        },
        { $set: { normalizedUsername: normalized } },
        { new: true }
      );

      if (updated) return copyUsername(this, updated);
    } catch (error) {
      // An older account may already hold the case-insensitive key. Keep its
      // existing username; never rewrite it to make the key fit.
      if (error?.code !== 11000) throw error;
    }

    const current = await UserModel.findById(userId);
    return current ? copyUsername(this, current) : this;
  }

  const base = baseUsername(this);

  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt += 1) {
    const candidate = usernameCandidate(base, attempt);
    const normalized = normalizeUsername(candidate);

    const [normalizedTaken, visibleTaken] = await Promise.all([
      UserModel.exists({
        normalizedUsername: normalized,
        _id: { $ne: userId },
      }),
      // Some legacy accounts have a username but no normalized key. Check the
      // visible value too so a generated handle cannot duplicate one of those.
      UserModel.exists({
        username: new RegExp(`^${escapeRegex(candidate)}$`, 'i'),
        _id: { $ne: userId },
      }),
    ]);

    if (normalizedTaken || visibleTaken) continue;

    try {
      const updated = await UserModel.findOneAndUpdate(
        {
          _id: userId,
          $and: [
            {
              $or: [
                { username: { $exists: false } },
                { username: '' },
                { username: null },
              ],
            },
            {
              $or: [
                { normalizedUsername: { $exists: false } },
                { normalizedUsername: '' },
                { normalizedUsername: null },
              ],
            },
          ],
        },
        { $set: { username: candidate, normalizedUsername: normalized } },
        { new: true, runValidators: true }
      );

      if (updated) return copyUsername(this, updated);
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    const current = await UserModel.findById(userId);
    if (current?.username) return copyUsername(this, current);
  }

  return this;
};

userSchema.methods.toJSON = function toJSON() {
  // Getters keep `role` normalised in every auth response.
  const user = this.toObject({ getters: true });
  delete user.password;
  return user;
};

userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
// Case-only duplicates are impossible because the key is the normalised form.
userSchema.index(
  { normalizedUsername: 1 },
  { unique: true, partialFilterExpression: { normalizedUsername: { $gt: '' } } }
);

export default mongoose.model('User', userSchema);

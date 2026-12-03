import mongoose from 'mongoose';

/**
 * A server-managed refresh session.
 *
 * The raw refresh token never reaches the database: only its SHA-256 hash is
 * stored, so a database leak cannot be replayed as a session. `familyId` ties a
 * token and all of its rotations together so that replaying an old token can
 * revoke the whole chain instead of only the one document.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    // The hash this session replaced. Seeing it again means a rotated token is
    // being replayed.
    previousTokenHash: {
      type: String,
      default: '',
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 255,
    },
    ip: {
      type: String,
      default: '',
      maxlength: 64,
    },
  },
  { timestamps: true }
);

// Expired sessions are removed by MongoDB itself.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ user: 1, revokedAt: 1 });

export default mongoose.model('Session', sessionSchema);

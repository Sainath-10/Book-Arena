import mongoose from 'mongoose';
import { BOOKING_STATUSES, SPORTS } from '../utils/constants.js';
import { computeFeeSplit } from '../utils/fees.js';

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    facility: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      required: true,
    },
    court: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Court',
      required: true,
    },
    facilityName: {
      type: String,
      required: true,
      trim: true,
    },
    courtName: {
      type: String,
      required: true,
      trim: true,
    },
    sport: {
      type: String,
      required: true,
      enum: SPORTS,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 30,
    },
    pricePaise: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    // Snapshot of the money split at booking time. The customer is charged
    // pricePaise only; the commission comes out of the host's share.
    commissionPercent: {
      type: Number,
      default: null,
    },
    platformFeePaise: {
      type: Number,
      default: null,
      min: 0,
    },
    hostNetAmountPaise: {
      type: Number,
      default: null,
      min: 0,
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'pending',
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: String,
      enum: ['customer', 'host', 'admin', null],
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    occupancyKeys: {
      type: [String],
      required: true,
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length > 0;
        },
        message: 'Booking must contain at least one occupancy key',
      },
    },
  },
  { timestamps: true }
);

/**
 * Keeps the money split consistent for any booking that predates it. Existing
 * snapshots are never recalculated, so historical bookings keep their original
 * commission even if the platform rate changes later.
 */
bookingSchema.pre('validate', function fillFeeSnapshot(next) {
  if (this.platformFeePaise === null || this.platformFeePaise === undefined) {
    Object.assign(this, computeFeeSplit(this.pricePaise));
  }
  next();
});

bookingSchema.index({ customer: 1, startAt: -1 });
bookingSchema.index({ facility: 1, startAt: 1 });
bookingSchema.index({ court: 1, startAt: 1 });
bookingSchema.index({ status: 1, expiresAt: 1 });

/**
 * This is the real double-booking guard.
 *
 * Every booking writes one 30-minute key for every occupied cell. The unique
 * compound multikey index means no two pending/confirmed bookings can share a
 * court + occupancy key. Because every interval is projected to all its cells,
 * overlapping intervals cannot both commit.
 */
bookingSchema.index(
  { court: 1, occupancyKeys: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'confirmed'] } },
    name: 'uniq_active_booking_slot',
  }
);

export default mongoose.model('Booking', bookingSchema);

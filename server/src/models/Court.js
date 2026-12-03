import mongoose from 'mongoose';
import {
  ENVIRONMENTS,
  MAX_COURT_PRICE_PAISE,
  SLOT_DURATIONS,
  SPORTS,
} from '../utils/constants.js';

const courtSchema = new mongoose.Schema(
  {
    facility: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Court name is required'],
      trim: true,
      minlength: [1, 'Court name is required'],
      maxlength: [60, 'Court name must be at most 60 characters'],
    },
    sport: {
      type: String,
      required: true,
      enum: SPORTS,
    },
    environment: {
      type: String,
      enum: ENVIRONMENTS,
      default: 'outdoor',
    },
    surface: {
      type: String,
      trim: true,
      default: '',
      maxlength: [60, 'Surface must be at most 60 characters'],
    },
    capacity: {
      type: Number,
      default: null,
      min: 1,
    },
    pricePerSlotPaise: {
      type: Number,
      required: true,
      min: [1, 'Price must be greater than zero'],
      max: [MAX_COURT_PRICE_PAISE, 'Price per slot cannot exceed ₹20,000'],
    },
    slotDurationMinutes: {
      type: Number,
      enum: SLOT_DURATIONS,
      default: 60,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// The unique index is the backend guard: a name can be reused only after the
// court that held it has been deleted.
courtSchema.index({ facility: 1, name: 1 }, { unique: true });
courtSchema.index({ facility: 1, isActive: 1 });
courtSchema.index({ facility: 1, sport: 1 });

export default mongoose.model('Court', courtSchema);

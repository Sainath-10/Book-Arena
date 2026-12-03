import mongoose from 'mongoose';
import {
  AMENITIES,
  FACILITY_STATUSES,
  SPORTS,
} from '../utils/constants.js';

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    landmark: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    // GeoJSON order is [longitude, latitude]; the numeric fields below keep the
    // same values in an obvious order for the rest of the app.
    coordinates: {
      type: [Number],
      default: undefined,
      validate: {
        validator(value) {
          return (
            value === undefined ||
            (Array.isArray(value) &&
              value.length === 2 &&
              value.every((item) => Number.isFinite(item)))
          );
        },
        message: 'Location coordinates must be [lng, lat]',
      },
    },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    formattedAddress: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    locality: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const timePattern = /^([01]\d|2[0-3]):(00|30)$/;

const facilitySchema = new mongoose.Schema(
  {
    // The account that manages this listing.
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Read-only compatibility field for facilities created before the
    // owner -> host rename. New records never write it, and any save of a
    // legacy record removes it after copying the reference to `host`.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    name: {
      type: String,
      required: [true, 'Facility name is required'],
      trim: true,
      minlength: [3, 'Facility name must be at least 3 characters'],
      maxlength: [120, 'Facility name must be at most 120 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Description must be at most 2,000 characters'],
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: locationSchema,
      default: undefined,
    },
    images: {
      type: [imageSchema],
      default: [],
      validate: {
        validator(value) {
          return value.length <= 6;
        },
        message: 'A facility can have at most 6 images',
      },
    },
    amenities: {
      type: [{ type: String, enum: AMENITIES }],
      default: [],
    },
    rules: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Rules must be at most 500 characters'],
    },
    openingTime: {
      type: String,
      default: '06:00',
      match: [timePattern, 'Opening time must be on a 30-minute boundary'],
    },
    closingTime: {
      type: String,
      default: '23:00',
      match: [timePattern, 'Closing time must be on a 30-minute boundary'],
    },
    openDays: {
      type: [{ type: Number, min: 0, max: 6 }],
      default: [0, 1, 2, 3, 4, 5, 6],
    },
    sports: {
      type: [{ type: String, enum: SPORTS }],
      default: [],
    },
    startingPricePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: FACILITY_STATUSES,
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

facilitySchema.post('init', function normalizeLegacyOwnership() {
  if (!this.host && this.owner) this.host = this.owner;
});

facilitySchema.pre('validate', function normalizeLegacyOwnership(next) {
  if (!this.host && this.owner) this.host = this.owner;
  // `owner` is not part of the current write model. Clearing it here makes the
  // next save of a legacy document a complete, canonical rewrite.
  if (this.owner) this.owner = undefined;
  next();
});

facilitySchema.pre('validate', function validateTimes(next) {
  if (this.openingTime >= this.closingTime) {
    this.invalidate(
      'closingTime',
      'Closing time must be later than opening time'
    );
  }
  next();
});

/**
 * Keeps the readable copy of a pin in sync with the raw coordinates. GeoJSON
 * order is [longitude, latitude]; `latitude`/`longitude` mirror them so the
 * rest of the app never has to remember which way round the array is.
 */
facilitySchema.pre('save', function syncLocationFields(next) {
  const location = this.location;
  const coordinates = location?.coordinates;

  if (
    Array.isArray(coordinates) &&
    coordinates.length === 2 &&
    coordinates.every((value) => Number.isFinite(Number(value)))
  ) {
    const longitude = Number(coordinates[0]);
    const latitude = Number(coordinates[1]);

    location.latitude = latitude;
    location.longitude = longitude;

    if (!location.formattedAddress) {
      const address = this.address || {};
      location.formattedAddress = [address.line1, address.area, address.city, address.state, address.pincode]
        .filter(Boolean)
        .join(', ');
    }
    if (!location.city) location.city = this.address?.city || '';
    if (!location.locality) location.locality = this.address?.area || '';
  }

  next();
});

/**
 * Matches both canonical and legacy ownership in one indexed query. The
 * compatibility branch disappears as records are saved through the model.
 */
facilitySchema.statics.ownedBy = function ownedBy(userId) {
  return { $or: [{ host: userId }, { owner: userId }] };
};

/**
 * Returns a plain object with a canonical host and no duplicate legacy field.
 * Documents use toObject(); lean query results are already plain objects.
 */
facilitySchema.statics.toCanonical = function toCanonical(facility) {
  if (!facility) return facility;
  const data =
    typeof facility.toObject === 'function' ? facility.toObject() : { ...facility };

  if (!data.host && data.owner) data.host = data.owner;
  delete data.owner;
  return data;
};

facilitySchema.set('toJSON', {
  transform(_document, value) {
    delete value.owner;
    return value;
  },
});

facilitySchema.index({ host: 1, createdAt: -1 });
facilitySchema.index({ owner: 1 }, { sparse: true });
facilitySchema.index({ status: 1, 'address.city': 1 });
facilitySchema.index({ location: '2dsphere' });
facilitySchema.index({
  name: 'text',
  description: 'text',
  'address.area': 'text',
  'address.city': 'text',
});

export default mongoose.model('Facility', facilitySchema);

import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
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
    rating: {
      type: Number,
      required: true,
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating must be at most 5'],
      validate: {
        validator(value) {
          return Number.isInteger(value);
        },
        message: 'Rating must be a whole number',
      },
    },
    comment: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Comment must be at most 1,000 characters'],
    },
  },
  { timestamps: true }
);

reviewSchema.index({ facility: 1, createdAt: -1 });
reviewSchema.index({ customer: 1, createdAt: -1 });

export default mongoose.model('Review', reviewSchema);

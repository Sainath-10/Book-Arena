import Booking from '../models/Booking.js';
import Facility from '../models/Facility.js';
import Review from '../models/Review.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { reviewDisplayName } from '../utils/displayName.js';
import { parsePagination } from '../utils/pagination.js';
import { withTransaction } from '../utils/transaction.js';
import { recalculateFacilityStats } from '../services/facilityStats.service.js';

export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment = '' } = req.body || {};

  if (!bookingId) {
    throw new AppError('bookingId is required', 400, 'VALIDATION_ERROR');
  }

  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('Rating must be a whole number from 1 to 5', 400, 'VALIDATION_ERROR', {
      rating: 'Choose a rating from 1 to 5',
    });
  }

  const trimmedComment = String(comment || '').trim();
  if (trimmedComment && (trimmedComment.length < 10 || trimmedComment.length > 1000)) {
    throw new AppError(
      'Comment must be between 10 and 1,000 characters',
      400,
      'VALIDATION_ERROR',
      { comment: 'Comment must be between 10 and 1,000 characters' }
    );
  }

  const booking = await Booking.findById(bookingId);

  if (!booking) {
    throw new AppError('Booking not found', 404, 'NOT_FOUND');
  }

  if (String(booking.customer) !== String(req.user._id)) {
    throw new AppError('You can only review your own booking', 403, 'FORBIDDEN');
  }

  if (booking.status !== 'confirmed') {
    throw new AppError('Only confirmed bookings can be reviewed', 422, 'BUSINESS_RULE_VIOLATION');
  }

  if (new Date(booking.endAt) >= new Date()) {
    throw new AppError('You can review after the booking has ended', 422, 'BUSINESS_RULE_VIOLATION');
  }

  const existing = await Review.findOne({ booking: booking._id });
  if (existing) {
    throw new AppError('This booking already has a review', 409, 'REVIEW_EXISTS');
  }

  const { review, stats } = await withTransaction(async (session) => {
    const created = new Review({
      booking: booking._id,
      customer: req.user._id,
      facility: booking.facility,
      rating: numericRating,
      comment: trimmedComment,
    });

    if (session) {
      await created.save({ session });
    } else {
      await created.save();
    }

    const facilityStats = await recalculateFacilityStats(booking.facility, session);

    return { review: created, stats: facilityStats };
  });

  res.status(201).json({
    data: {
      review,
      facilityRating: {
        ratingAverage: stats.ratingAverage,
        reviewCount: stats.reviewCount,
      },
    },
  });
});

export const listFacilityReviews = asyncHandler(async (req, res) => {
  const facility = await Facility.findOne({
    _id: req.params.id,
    status: 'approved',
  }).select('_id');

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query, {
    defaultLimit: 12,
  });

  const [reviews, total] = await Promise.all([
    Review.find({ facility: facility._id })
      .populate('customer', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNumber)
      .lean(),
    Review.countDocuments({ facility: facility._id }),
  ]);

  res.json({
    data: reviews.map((review) => ({
      id: review._id,
      rating: review.rating,
      comment: review.comment,
      customerName: reviewDisplayName(review.customer?.name),
      createdAt: review.createdAt,
    })),
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

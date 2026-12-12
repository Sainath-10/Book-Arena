import Booking from '../models/Booking.js';
import Review from '../models/Review.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  confirmBooking as confirmBookingService,
  createBooking as createBookingService,
} from '../services/booking.service.js';
import { expirePendingBookings } from '../services/availability.service.js';
import { isFacilityHost } from '../utils/hostAccess.js';
import { parsePagination } from '../utils/pagination.js';
import { maskPhone } from '../utils/validation.js';

function bookingFlags(booking, reviewedBookingIds) {
  const now = new Date();
  const hasReview = reviewedBookingIds.has(String(booking._id));
  const canCancel =
    ['pending', 'confirmed'].includes(booking.status) &&
    new Date(booking.startAt) > now;
  const canReview =
    booking.status === 'confirmed' &&
    new Date(booking.endAt) < now &&
    !hasReview;

  return { canCancel, canReview, hasReview };
}

async function loadBookingForUser(bookingId, user) {
  const booking = await Booking.findById(bookingId)
    .populate('customer', 'name email phone')
    .populate('facility')
    .populate('court');

  if (!booking) {
    throw new AppError('Booking not found', 404, 'NOT_FOUND');
  }

  const isCustomer =
    booking.customer &&
    String(booking.customer._id) === String(user._id);
  const isHost = isFacilityHost(booking.facility, user);
  const isAdmin = user.role === 'admin';

  if (!isCustomer && !isHost && !isAdmin) {
    throw new AppError('Booking not found', 404, 'NOT_FOUND');
  }

  return { booking, isCustomer, isFacilityHost: isHost, isAdmin };
}

export const createBooking = asyncHandler(async (req, res) => {
  const { courtId, startAt, slotCount = 1 } = req.body || {};

  if (!courtId || !startAt) {
    throw new AppError('courtId and startAt are required', 400, 'VALIDATION_ERROR');
  }

  const booking = await createBookingService({
    userId: req.user._id,
    courtId,
    startAt,
    slotCount,
  });

  res.status(201).json({ data: { booking } });
});

export const confirmBooking = asyncHandler(async (req, res) => {
  const booking = await confirmBookingService({
    bookingId: req.params.id,
    userId: req.user._id,
  });

  res.json({ data: { booking } });
});

export const listMyBookings = asyncHandler(async (req, res) => {
  await expirePendingBookings();

  const { status } = req.query;
  const query = { customer: req.user._id };
  if (status) query.status = status;

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query, {
    defaultLimit: 12,
  });

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .sort({ startAt: -1 })
      .skip(skip)
      .limit(limitNumber)
      .lean(),
    Booking.countDocuments(query),
  ]);

  const reviews = await Review.find({
    booking: { $in: bookings.map((booking) => booking._id) },
  })
    .select('booking')
    .lean();

  const reviewed = new Set(reviews.map((review) => String(review.booking)));

  res.json({
    data: bookings.map((booking) => ({
      ...booking,
      ...bookingFlags(booking, reviewed),
    })),
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

export const getBooking = asyncHandler(async (req, res) => {
  await expirePendingBookings();

  const { booking, isFacilityHost } = await loadBookingForUser(
    req.params.id,
    req.user
  );

  const review = await Review.findOne({ booking: booking._id }).lean();
  const reviewed = new Set(review ? [String(booking._id)] : []);

  const payload = booking.toObject();

  // Facility hosts only see full contact details for confirmed bookings.
  if (isFacilityHost && payload.status !== 'confirmed' && payload.customer) {
    payload.customer = {
      ...payload.customer,
      phone: maskPhone(payload.customer.phone),
    };
  }

  res.json({
    data: {
      booking: {
        ...payload,
        review,
        ...bookingFlags(booking, reviewed),
      },
    },
  });
});

export const cancelBooking = asyncHandler(async (req, res) => {
  await expirePendingBookings();

  const { booking, isFacilityHost, isAdmin } = await loadBookingForUser(
    req.params.id,
    req.user
  );

  if (!['pending', 'confirmed'].includes(booking.status)) {
    throw new AppError('This booking cannot be cancelled', 409, 'INVALID_STATE');
  }

  if (new Date(booking.startAt) <= new Date()) {
    throw new AppError('A booking cannot be cancelled after it has started', 409, 'INVALID_STATE');
  }

  const cancelledBy = isAdmin
    ? 'admin'
    : isFacilityHost
      ? 'host'
      : 'customer';

  // Claim the cancellation with one atomic write *before* talking to the payment
  // provider. A read-then-save sequence lets two requests (a double click, or a
  // customer and the host at the same moment) both pass the checks above and
  // both issue a refund. Here the state change is what picks the winner: only
  // one request can match `status: pending|confirmed`, and the other gets a 409.
  const claimed = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      status: { $in: ['pending', 'confirmed'] },
      startAt: { $gt: new Date() },
    },
    {
      $set: {
        status: 'cancelled',
        cancelledBy,
        cancellationReason: String(req.body?.reason || '').trim(),
        cancelledAt: new Date(),
        refundAmountPaise: 0,
      },
    },
    { new: true }
  );

  if (!claimed) {
    throw new AppError('This booking can no longer be cancelled', 409, 'INVALID_STATE');
  }

  // Book Arena does not collect money online. Cancellation therefore never
  // issues a provider refund; the booking and its price snapshot remain intact
  // for the host's records, with a zero refund amount.
  res.json({
    data: {
      booking: claimed,
      refundAmountPaise: claimed.refundAmountPaise || 0,
    },
  });
});

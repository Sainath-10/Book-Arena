import Booking from '../models/Booking.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { parsePagination } from '../utils/pagination.js';

export const listAdminBookings = asyncHandler(async (req, res) => {
  const { status, facility, from, to } = req.query;
  const query = {};

  if (status) query.status = status;
  if (facility) query.facility = facility;

  if (from || to) {
    query.startAt = {};
    if (from) query.startAt.$gte = new Date(from);
    if (to) query.startAt.$lte = new Date(to);
  }

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query);

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .sort({ startAt: -1 })
      .skip(skip)
      .limit(limitNumber)
      .populate('customer', 'name email phone')
      .populate('facility', 'name')
      .populate('court', 'name sport')
      .lean(),
    Booking.countDocuments(query),
  ]);

  res.json({
    data: bookings,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

export const getAdminBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('customer', 'name email phone')
    .populate('facility', 'name address')
    .populate('court', 'name sport');

  if (!booking) {
    throw new AppError('Booking not found', 404, 'NOT_FOUND');
  }

  res.json({ data: { booking } });
});

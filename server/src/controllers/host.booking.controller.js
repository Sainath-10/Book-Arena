import Booking from '../models/Booking.js';
import Facility from '../models/Facility.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { parsePagination } from '../utils/pagination.js';
import { maskPhone } from '../utils/validation.js';

export const listHostBookings = asyncHandler(async (req, res) => {
  const facilities = await Facility.find(Facility.ownedBy(req.user._id))
    .select('_id')
    .lean();
  const facilityIds = facilities.map((facility) => facility._id);

  const { facility, status, from, to } = req.query;
  const query = { facility: { $in: facilityIds } };

  if (facility) {
    const ownsFacility = facilityIds.some(
      (facilityId) => String(facilityId) === String(facility)
    );

    if (!ownsFacility) {
      throw new AppError('Facility not found', 404, 'NOT_FOUND');
    }

    query.facility = facility;
  }

  if (status) query.status = status;

  if (from || to) {
    query.startAt = {};
    if (from) query.startAt.$gte = new Date(from);
    if (to) query.startAt.$lte = new Date(to);
  }

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query, {
    defaultLimit: 20,
  });

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .sort({ startAt: -1 })
      .skip(skip)
      .limit(limitNumber)
      .populate('customer', 'name phone')
      .populate('facility', 'name')
      .populate('court', 'name sport')
      .lean(),
    Booking.countDocuments(query),
  ]);

  const data = bookings.map((booking) => ({
    ...booking,
    customer: booking.customer
      ? {
          ...booking.customer,
          phone:
            booking.status === 'confirmed'
              ? booking.customer.phone
              : maskPhone(booking.customer.phone),
        }
      : null,
  }));

  res.json({
    data,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

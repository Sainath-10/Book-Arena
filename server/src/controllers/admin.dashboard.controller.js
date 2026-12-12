import Booking from '../models/Booking.js';
import Facility from '../models/Facility.js';
import User from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import { roleQuery } from '../utils/constants.js';

export const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    userCount,
    hostCount,
    facilityCount,
    pendingFacilities,
    bookingCount,
    revenue,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: roleQuery('host') }),
    Facility.countDocuments(),
    Facility.countDocuments({ status: 'pending' }),
    Booking.countDocuments(),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $group: { _id: null, total: { $sum: '$pricePaise' } } },
    ]),
  ]);

  res.json({
    data: {
      users: userCount,
      hosts: hostCount,
      facilities: facilityCount,
      pendingFacilities,
      bookings: bookingCount,
      confirmedRevenuePaise: revenue[0]?.total || 0,
    },
  });
});

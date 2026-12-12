import Booking from '../models/Booking.js';
import Court from '../models/Court.js';
import Facility from '../models/Facility.js';
import asyncHandler from '../utils/asyncHandler.js';

export const getHostDashboard = asyncHandler(async (req, res) => {
  const facilities = await Facility.find(Facility.ownedBy(req.user._id))
    .select('_id name status')
    .lean();

  const facilityIds = facilities.map((facility) => facility._id);

  const [courtCount, bookingCount, upcomingBookings, revenue, recentBookings] =
    await Promise.all([
      Court.countDocuments({ facility: { $in: facilityIds } }),
      Booking.countDocuments({ facility: { $in: facilityIds } }),
      Booking.countDocuments({
        facility: { $in: facilityIds },
        status: 'confirmed',
        startAt: { $gte: new Date() },
      }),
      Booking.aggregate([
        { $match: { facility: { $in: facilityIds }, status: 'confirmed' } },
        { $group: { _id: null, total: { $sum: '$pricePaise' } } },
      ]),
      Booking.find({ facility: { $in: facilityIds } })
        .sort({ startAt: -1 })
        .limit(6)
        .populate('facility', 'name')
        .populate('court', 'name')
        .populate('customer', 'name')
        .lean(),
    ]);

  res.json({
    data: {
      facilityCount: facilities.length,
      courtCount,
      bookingCount,
      upcomingBookings,
      confirmedRevenuePaise: revenue[0]?.total || 0,
      facilities,
      recentBookings,
    },
  });
});

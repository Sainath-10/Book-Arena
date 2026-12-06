import mongoose from 'mongoose';
import Court from '../models/Court.js';
import Facility from '../models/Facility.js';
import Review from '../models/Review.js';

export async function recalculateFacilityStats(facilityId, session = null) {
  let courtQuery = Court.find({
    facility: facilityId,
    isActive: true,
  });
  if (session) courtQuery = courtQuery.session(session);
  const courts = await courtQuery.lean();

  const sports = [...new Set(courts.map((court) => court.sport))];
  const startingPricePaise = courts.length
    ? Math.min(...courts.map((court) => court.pricePerSlotPaise))
    : 0;

  const aggregate = Review.aggregate([
    { $match: { facility: new mongoose.Types.ObjectId(facilityId) } },
    {
      $group: {
        _id: null,
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (session) aggregate.session(session);

  const [stats] = await aggregate;

  const update = {
    sports,
    startingPricePaise,
    ratingAverage: stats ? Math.round(stats.average * 10) / 10 : 0,
    reviewCount: stats ? stats.count : 0,
  };

  const options = session ? { session } : {};
  await Facility.findByIdAndUpdate(facilityId, update, options);

  return update;
}

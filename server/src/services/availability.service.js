import Booking from '../models/Booking.js';
import Court from '../models/Court.js';
import {
  generateSlots,
  getIstDayBounds,
} from '../utils/slotTime.js';

export async function expirePendingBookings() {
  const result = await Booking.updateMany(
    {
      status: 'pending',
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: 'expired' } }
  );

  return result.modifiedCount || 0;
}

export async function getAvailabilityForFacility(facility, dateStr) {
  await expirePendingBookings();

  const courts = await Court.find({
    facility: facility._id,
    isActive: true,
  }).sort({ name: 1 });

  const { start, end } = getIstDayBounds(dateStr);

  const activeBookings = await Booking.find({
    facility: facility._id,
    status: { $in: ['pending', 'confirmed'] },
    startAt: { $lt: end },
    endAt: { $gt: start },
  })
    .select('court startAt endAt status')
    .lean();

  const now = new Date();

  // Group once by court instead of rescanning every booking for every slot of
  // every court. Same result, one pass over the day's bookings.
  const bookingsByCourt = new Map();

  activeBookings.forEach((booking) => {
    const key = String(booking.court);
    if (!bookingsByCourt.has(key)) bookingsByCourt.set(key, []);
    bookingsByCourt.get(key).push(booking);
  });

  return courts.map((court) => {
    const courtBookings = bookingsByCourt.get(String(court._id)) || [];
    const slots = generateSlots({
      dateStr,
      openingTime: facility.openingTime,
      closingTime: facility.closingTime,
      slotDurationMinutes: court.slotDurationMinutes,
      pricePerSlotPaise: court.pricePerSlotPaise,
    }).map((slot) => {
      const overlap = courtBookings.find(
        (booking) =>
          new Date(booking.startAt) < slot.endAt &&
          new Date(booking.endAt) > slot.startAt
      );

      let state = 'available';
      if (slot.startAt <= now) {
        state = 'past';
      } else if (overlap) {
        state = overlap.status === 'confirmed' ? 'booked' : 'pending';
      }

      return {
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
        label: slot.label,
        pricePaise: slot.pricePaise,
        state,
      };
    });

    return {
      courtId: court._id,
      name: court.name,
      sport: court.sport,
      environment: court.environment,
      surface: court.surface,
      pricePerSlotPaise: court.pricePerSlotPaise,
      slotDurationMinutes: court.slotDurationMinutes,
      slots,
    };
  });
}

import Booking from '../models/Booking.js';
import Court from '../models/Court.js';
import AppError from '../utils/AppError.js';
import { generateBookingCode } from '../utils/bookingCode.js';
import {
  generateOccupancyKeys,
  generateSlots,
  getIstDateString,
  isAlignedTo30Minutes,
  isWithinBookingWindow,
  istDayOfWeek,
} from '../utils/slotTime.js';
import { computeFeeSplit } from '../utils/fees.js';
import { BOOKING_HOLD_MS } from '../utils/constants.js';
import { expirePendingBookings } from './availability.service.js';

const MAX_SLOTS_PER_BOOKING = 8;

export async function createBooking({ userId, courtId, startAt, slotCount = 1 }) {
  const court = await Court.findById(courtId).populate('facility');

  if (!court) {
    throw new AppError('Court not found', 404, 'NOT_FOUND');
  }

  const facility = court.facility;

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  if (facility.status !== 'approved') {
    throw new AppError(
      'This facility is not accepting bookings',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  if (!court.isActive) {
    throw new AppError('This court is not available', 422, 'BUSINESS_RULE_VIOLATION');
  }

  const start = new Date(startAt);

  if (Number.isNaN(start.getTime())) {
    throw new AppError('Invalid start time', 400, 'VALIDATION_ERROR');
  }

  const dateStr = getIstDateString(start);

  if (!isWithinBookingWindow(dateStr)) {
    throw new AppError(
      'Bookings are available from today up to 30 days ahead',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  if (!facility.openDays.includes(istDayOfWeek(dateStr))) {
    throw new AppError('The facility is closed on this day', 422, 'BUSINESS_RULE_VIOLATION');
  }

  if (!isAlignedTo30Minutes(start)) {
    throw new AppError(
      'Start time must be aligned to a 30-minute boundary',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  const slots = generateSlots({
    dateStr,
    openingTime: facility.openingTime,
    closingTime: facility.closingTime,
    slotDurationMinutes: court.slotDurationMinutes,
    pricePerSlotPaise: court.pricePerSlotPaise,
  });

  const count = Number.parseInt(slotCount, 10);

  if (!Number.isInteger(count) || count < 1 || count > MAX_SLOTS_PER_BOOKING) {
    throw new AppError(
      `You can book between 1 and ${MAX_SLOTS_PER_BOOKING} consecutive slots`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const slotIndex = slots.findIndex(
    (candidate) => candidate.startAt.getTime() === start.getTime()
  );

  if (slotIndex === -1) {
    throw new AppError(
      'The selected time is not a valid slot for this court',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  // A multi-slot booking stays one document: a contiguous run of slots on the
  // same court and date, priced and duration-summed from those actual slots.
  const selectedSlots = slots.slice(slotIndex, slotIndex + count);

  if (selectedSlots.length !== count) {
    throw new AppError(
      'The selected slots run past the facility closing time',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  const firstSlot = selectedSlots[0];
  const lastSlot = selectedSlots[selectedSlots.length - 1];

  if (firstSlot.startAt <= new Date()) {
    throw new AppError('Cannot book a slot in the past', 422, 'BUSINESS_RULE_VIOLATION');
  }

  await expirePendingBookings();

  // One occupancy key per 30-minute cell across the whole range, so the unique
  // index rejects any overlapping booking in a single atomic write.
  const occupancyKeys = generateOccupancyKeys(firstSlot.startAt, lastSlot.endAt);
  const pricePaise = selectedSlots.reduce((total, item) => total + item.pricePaise, 0);
  const feeSplit = computeFeeSplit(pricePaise);
  const expiresAt = new Date(Date.now() + BOOKING_HOLD_MS);

  const payload = {
    customer: userId,
    facility: facility._id,
    court: court._id,
    facilityName: facility.name,
    courtName: court.name,
    sport: court.sport,
    startAt: firstSlot.startAt,
    endAt: lastSlot.endAt,
    durationMinutes: count * court.slotDurationMinutes,
    pricePaise,
    currency: 'INR',
    ...feeSplit,
    status: 'pending',
    expiresAt,
    occupancyKeys,
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await Booking.create({
        ...payload,
        bookingCode: generateBookingCode(),
      });
    } catch (error) {
      const bookingCodeCollision =
        error?.code === 11000 && error?.keyPattern?.bookingCode;

      if (bookingCodeCollision && attempt < 2) {
        continue;
      }

      throw error;
    }
  }

  throw new AppError('Could not create booking', 500, 'INTERNAL_ERROR');
}

/**
 * Direct confirmation for the no-online-payment flow. The held slots are
 * re-validated (court, facility, expiry and occupancy) and the booking moves to
 * confirmed without creating a Payment record.
 */
export async function confirmBooking({ bookingId, userId }) {
  await expirePendingBookings();

  const booking = await Booking.findById(bookingId);

  if (!booking || String(booking.customer) !== String(userId)) {
    throw new AppError('Booking not found', 404, 'NOT_FOUND');
  }

  if (booking.status === 'confirmed') {
    return Booking.findById(booking._id).populate('facility court');
  }

  if (booking.status === 'expired') {
    throw new AppError('The slot hold expired. Please pick another slot.', 410, 'INVALID_STATE');
  }

  if (booking.status !== 'pending') {
    throw new AppError(
      'This booking can no longer be confirmed. Please pick another slot.',
      422,
      'INVALID_STATE'
    );
  }

  if (booking.expiresAt && booking.expiresAt <= new Date()) {
    booking.status = 'expired';
    await booking.save();
    throw new AppError('The slot hold expired. Please pick another slot.', 410, 'INVALID_STATE');
  }

  if (new Date(booking.startAt) <= new Date()) {
    throw new AppError(
      'The selected start time has already passed. Please pick another slot.',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  const court = await Court.findById(booking.court).populate('facility');

  if (!court || !court.isActive) {
    throw new AppError('This court is no longer available', 422, 'BUSINESS_RULE_VIOLATION');
  }

  if (!court.facility || court.facility.status !== 'approved') {
    throw new AppError('This facility is not accepting bookings', 422, 'BUSINESS_RULE_VIOLATION');
  }

  // The overlap check is not repeated here: this booking already holds its
  // occupancy keys through the unique index, so no other active booking can
  // own any of them. What still needs guarding is the state change itself.
  //
  // One conditional write performs it. Two confirmations racing each other (or a
  // confirmation racing the expiry sweep) both hit MongoDB's atomic
  // findAndModify, so exactly one request can match `status: 'pending'` and the
  // loser gets a clear conflict instead of overwriting the winner.
  const feeSplit =
    booking.platformFeePaise === null || booking.platformFeePaise === undefined
      ? computeFeeSplit(booking.pricePaise)
      : {};

  const confirmed = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      customer: userId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
      startAt: { $gt: new Date() },
    },
    { $set: { ...feeSplit, status: 'confirmed', expiresAt: null } },
    { new: true }
  );

  if (!confirmed) {
    throw new AppError(
      'This booking can no longer be confirmed. Please pick another slot.',
      409,
      'INVALID_STATE'
    );
  }

  return Booking.findById(confirmed._id).populate('facility court');
}

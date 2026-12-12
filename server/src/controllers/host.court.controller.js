import Court from '../models/Court.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findHostFacility } from '../utils/hostAccess.js';
import { recalculateFacilityStats } from '../services/facilityStats.service.js';

function applyCourtFields(court, body = {}) {
  if (body.name !== undefined) court.name = String(body.name).trim();
  if (body.sport !== undefined) court.sport = body.sport;
  if (body.environment !== undefined) court.environment = body.environment;
  if (body.surface !== undefined) court.surface = String(body.surface).trim();
  if (body.capacity !== undefined) {
    court.capacity =
      body.capacity === '' || body.capacity === null ? null : Number(body.capacity);
  }
  if (body.pricePerSlotPaise !== undefined) {
    court.pricePerSlotPaise = Number(body.pricePerSlotPaise);
  }
  if (body.slotDurationMinutes !== undefined) {
    court.slotDurationMinutes = Number(body.slotDurationMinutes);
  }
  if (body.isActive !== undefined) court.isActive = Boolean(body.isActive);
}

async function ensureCourtNameAvailable(facilityId, name, excludeId = null) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return;

  const existing = await Court.exists({
    facility: facilityId,
    name: trimmed,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });

  if (existing) {
    throw new AppError(
      'A court with this name already exists in the facility',
      409,
      'COURT_NAME_EXISTS'
    );
  }
}

export const listCourts = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);
  const courts = await Court.find({ facility: facility._id }).sort({ name: 1 });

  res.json({ data: courts });
});

export const createCourt = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);
  const court = new Court({ facility: facility._id });

  applyCourtFields(court, req.body || {});
  await ensureCourtNameAvailable(facility._id, court.name);
  await court.save();
  await recalculateFacilityStats(facility._id);

  res.status(201).json({ data: { court } });
});

export const updateCourt = asyncHandler(async (req, res) => {
  const court = await Court.findById(req.params.courtId);

  if (!court) {
    throw new AppError('Court not found', 404, 'NOT_FOUND');
  }

  const facility = await findHostFacility(court.facility, req.user);

  applyCourtFields(court, req.body || {});
  await ensureCourtNameAvailable(facility._id, court.name, court._id);
  await court.save();
  await recalculateFacilityStats(facility._id);

  res.json({ data: { court } });
});

export const deleteCourt = asyncHandler(async (req, res) => {
  const court = await Court.findById(req.params.courtId);

  if (!court) {
    throw new AppError('Court not found', 404, 'NOT_FOUND');
  }

  const facility = await findHostFacility(court.facility, req.user);

  await court.deleteOne();
  await recalculateFacilityStats(facility._id);

  return res.json({ data: { deleted: true } });
});

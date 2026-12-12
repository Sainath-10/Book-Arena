import Court from '../models/Court.js';
import Facility from '../models/Facility.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { parsePagination } from '../utils/pagination.js';
import { escapeRegex } from '../utils/validation.js';

export const listAdminFacilities = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const query = {};

  if (status) query.status = status;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ name: regex }, { 'address.city': regex }];
  }

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query);

  const [facilities, total] = await Promise.all([
    Facility.find(query)
      .populate('host', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNumber),
    Facility.countDocuments(query),
  ]);

  res.json({
    data: facilities.map((facility) => Facility.toCanonical(facility)),
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

export const getAdminFacility = asyncHandler(async (req, res) => {
  const facility = await Facility.findById(req.params.id).populate(
    'host',
    'name email phone'
  );

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  const courts = await Court.find({ facility: facility._id }).sort({ name: 1 });

  res.json({ data: { facility, courts } });
});

export const approveFacility = asyncHandler(async (req, res) => {
  const facility = await Facility.findById(req.params.id);

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  if (!['pending', 'rejected'].includes(facility.status)) {
    throw new AppError('Only pending or rejected facilities can be approved', 409, 'INVALID_STATE');
  }

  // A facility may have no courts yet; approval is about the listing itself.
  facility.status = 'approved';
  facility.rejectionReason = '';
  await facility.save();

  res.json({ data: { facility } });
});

export const rejectFacility = asyncHandler(async (req, res) => {
  const reason = String(req.body?.reason || '').trim();

  if (!reason) {
    throw new AppError('A rejection reason is required', 400, 'VALIDATION_ERROR');
  }

  const facility = await Facility.findById(req.params.id);

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  if (facility.status !== 'pending') {
    throw new AppError('Only pending facilities can be rejected', 409, 'INVALID_STATE');
  }

  facility.status = 'rejected';
  facility.rejectionReason = reason;
  await facility.save();

  res.json({ data: { facility } });
});

export const suspendFacility = asyncHandler(async (req, res) => {
  const reason = String(req.body?.reason || '').trim();

  if (!reason) {
    throw new AppError('A suspension reason is required', 400, 'VALIDATION_ERROR');
  }

  const facility = await Facility.findById(req.params.id);

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  if (facility.status !== 'approved') {
    throw new AppError('Only approved facilities can be suspended', 409, 'INVALID_STATE');
  }

  facility.status = 'suspended';
  facility.rejectionReason = reason;
  await facility.save();

  res.json({ data: { facility } });
});

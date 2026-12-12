import Booking from '../models/Booking.js';
import Court from '../models/Court.js';
import Facility from '../models/Facility.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { parseCoordinates } from '../utils/geo.js';
import { findHostFacility } from '../utils/hostAccess.js';
import { normalizePhone } from '../utils/validation.js';
import { recalculateFacilityStats } from '../services/facilityStats.service.js';

function slugify(value) {
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function uniqueSlug(name, city, excludeId = null) {
  const base = slugify(`${name} ${city || ''}`) || slugify(name) || 'facility';
  let slug = base;
  let counter = 2;

  while (
    await Facility.exists({
      slug,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    slug = `${base}-${counter}`;
    counter += 1;
  }

  return slug;
}

const LOCATION_ERROR = 'Please select and confirm the facility location on the map.';


function collectFacilityErrors(facility) {
  const errors = {};
  const name = String(facility.name || '').trim();
  const description = String(facility.description || '').trim();
  const address = facility.address || {};
  const phone = String(facility.phone || '').trim();

  if (!name) errors.name = 'Enter a facility name.';
  else if (name.length < 3) errors.name = 'Facility name must be at least 3 characters.';
  else if (name.length > 120) errors.name = 'Facility name must be at most 120 characters.';

  if (!description) errors.description = 'Add a valid description.';
  else if (description.length < 40)
    errors.description = 'Add a valid description of at least 40 characters.';
  else if (description.length > 2000)
    errors.description = 'Description must be at most 2,000 characters.';

  if (phone && !normalizePhone(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (!String(address.line1 || '').trim())
    errors['address.line1'] = 'Enter the facility address.';
  if (!String(address.area || '').trim())
    errors['address.area'] = 'Enter the area or locality.';
  if (!String(address.city || '').trim())
    errors['address.city'] = 'Enter the city.';

  if (!parseCoordinates(facility.location)) errors.location = LOCATION_ERROR;

  if (!Array.isArray(facility.openDays) || facility.openDays.length === 0) {
    errors.openDays = 'Select at least one open day.';
  }

  if (String(facility.closingTime) <= String(facility.openingTime)) {
    errors.closingTime = 'Closing time must be later than opening time.';
  }

  return errors;
}

function assertFacilityValid(facility, action) {
  const errors = collectFacilityErrors(facility);
  if (Object.keys(errors).length === 0) return;

  throw new AppError(
    `Please fix the highlighted facility details before ${action}.`,
    400,
    'VALIDATION_ERROR',
    errors
  );
}

function applyFacilityFields(facility, body) {
  const simpleFields = [
    'name',
    'description',
    'phone',
    'rules',
    'openingTime',
    'closingTime',
  ];

  simpleFields.forEach((field) => {
    if (body[field] !== undefined) {
      facility[field] = body[field];
    }
  });

  if (body.address && typeof body.address === 'object') {
    const currentAddress = facility.address?.toObject
      ? facility.address.toObject()
      : facility.address || {};
    facility.address = { ...currentAddress, ...body.address };
  }

  if (Array.isArray(body.amenities)) {
    facility.amenities = body.amenities;
  }

  if (Array.isArray(body.openDays)) {
    facility.openDays = body.openDays.map(Number);
  }

  if (Array.isArray(body.images)) {
    facility.images = body.images
      .filter((image) => image && image.url)
      .map((image) => ({
        url: String(image.url),
        publicId: String(image.publicId || ''),
      }));
  }

  if (body.location !== undefined) {
    const coordinates = parseCoordinates(body.location);

    if (coordinates) {
      const { longitude, latitude } = coordinates;
      const address = facility.address || {};
      facility.location = {
        type: 'Point',
        coordinates: [longitude, latitude],
        latitude,
        longitude,
        formattedAddress:
          body.location.formattedAddress ||
          [address.line1, address.area, address.city, address.state, address.pincode]
            .filter(Boolean)
            .join(', '),
        city: body.location.city || address.city || '',
        locality: body.location.locality || address.area || '',
      };
    } else {
      facility.location = undefined;
    }
  }
}

export const listHostFacilities = asyncHandler(async (req, res) => {
  const facilities = await Facility.find(Facility.ownedBy(req.user._id))
    .sort({ createdAt: -1 })
    .lean();

  const counts = await Court.aggregate([
    { $match: { facility: { $in: facilities.map((facility) => facility._id) } } },
    {
      $group: {
        _id: '$facility',
        count: { $sum: 1 },
        activeCount: { $sum: { $cond: ['$isActive', 1, 0] } },
      },
    },
  ]);

  const statsByFacility = new Map(counts.map((row) => [String(row._id), row]));

  res.json({
    data: facilities.map((facility) => {
      const stats = statsByFacility.get(String(facility._id));
      return {
        ...Facility.toCanonical(facility),
        courtCount: stats?.count || 0,
        activeCourtCount: stats?.activeCount || 0,
      };
    }),
  });
});

function buildCourtInputs(facilityId, payloads) {
  if (!Array.isArray(payloads)) return [];

  return payloads.map(
    (payload) =>
      new Court({
        ...payload,
        facility: facilityId,
        name: String(payload?.name || '').trim(),
      })
  );
}

function collectCourtErrors(courts) {
  const errors = {};
  const names = new Map();

  courts.forEach((court, index) => {
    const validation = court.validateSync();

    Object.entries(validation?.errors || {}).forEach(([field, detail]) => {
      errors[`courts.${index}.${field}`] = detail.message;
    });

    const key = String(court.name || '').trim().toLowerCase();
    if (!key) return;

    if (names.has(key)) {
      errors[`courts.${index}.name`] = 'Court names must be unique within this facility.';
    } else {
      names.set(key, index);
    }
  });

  return errors;
}

export const createFacility = asyncHandler(async (req, res) => {
  const body = req.body || {};

  if (!parseCoordinates(body.location)) {
    throw new AppError(LOCATION_ERROR, 400, 'VALIDATION_ERROR', {
      location: LOCATION_ERROR,
    });
  }

  const facility = new Facility({ host: req.user._id });

  applyFacilityFields(facility, body);
  facility.slug = await uniqueSlug(facility.name || 'facility', facility.address?.city);
  assertFacilityValid(facility, 'publishing');

  const courtInputs = buildCourtInputs(facility._id, body.courts);
  const courtErrors = collectCourtErrors(courtInputs);

  if (Object.keys(courtErrors).length > 0) {
    throw new AppError(
      'Please fix the highlighted court details before continuing.',
      400,
      'VALIDATION_ERROR',
      courtErrors
    );
  }

  let facilitySaved = false;

  try {
    await facility.save();
    facilitySaved = true;

    for (const court of courtInputs) {
      await court.save();
    }

    await recalculateFacilityStats(facility._id);
  } catch (error) {
    // A failed court write should not leave a half-created facility behind.
    if (facilitySaved) {
      await Court.deleteMany({ facility: facility._id }).catch(() => {});
      await Facility.deleteOne({ _id: facility._id }).catch(() => {});
    }
    throw error;
  }

  res.status(201).json({
    data: {
      facility,
      courts: courtInputs,
    },
  });
});

export const getHostFacility = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);
  const courts = await Court.find({ facility: facility._id }).sort({ name: 1 });

  res.json({ data: { facility, courts } });
});

export const updateFacility = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);
  const body = req.body || {};

  if (body.location !== undefined && !parseCoordinates(body.location)) {
    throw new AppError(LOCATION_ERROR, 400, 'VALIDATION_ERROR', {
      location: LOCATION_ERROR,
    });
  }

  const scheduleChanged =
    (body.openingTime !== undefined && body.openingTime !== facility.openingTime) ||
    (body.closingTime !== undefined && body.closingTime !== facility.closingTime) ||
    (Array.isArray(body.openDays) &&
      body.openDays.map(Number).sort().join(',') !==
        [...facility.openDays].sort().join(','));

  if (scheduleChanged) {
    const hasFutureBookings = await Booking.exists({
      facility: facility._id,
      status: { $in: ['pending', 'confirmed'] },
      startAt: { $gte: new Date() },
    });

    if (hasFutureBookings) {
      throw new AppError(
        'Opening hours cannot change while this facility has future active bookings',
        409,
        'INVALID_STATE'
      );
    }
  }

  applyFacilityFields(facility, body);
  assertFacilityValid(facility, 'saving changes');

  if (body.name !== undefined) {
    facility.slug = await uniqueSlug(facility.name, facility.address?.city, facility._id);
  }

  await facility.save();

  res.json({ data: { facility } });
});

export const deleteFacility = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);

  const hasBookings = await Booking.exists({ facility: facility._id });
  if (hasBookings) {
    throw new AppError('This facility has bookings and cannot be deleted', 409, 'INVALID_STATE');
  }

  await Court.deleteMany({ facility: facility._id });
  await facility.deleteOne();

  res.status(204).send();
});

export const submitFacility = asyncHandler(async (req, res) => {
  const facility = await findHostFacility(req.params.id, req.user);

  if (facility.status !== 'rejected') {
    throw new AppError('Only rejected facilities can be resubmitted', 409, 'INVALID_STATE');
  }

  assertFacilityValid(facility, 'resubmitting');

  facility.status = 'pending';
  facility.rejectionReason = '';
  await facility.save();

  res.json({ data: { facility } });
});

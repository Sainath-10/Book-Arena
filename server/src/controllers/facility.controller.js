import Court from '../models/Court.js';
import Facility from '../models/Facility.js';
import Review from '../models/Review.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { reviewDisplayName } from '../utils/displayName.js';
import { escapeRegex } from '../utils/validation.js';
import { haversineKm, parseCoordinates, parseOrigin, roundDistance } from '../utils/geo.js';
import {
  isValidDateString,
  isWithinBookingWindow,
  istDayOfWeek,
} from '../utils/slotTime.js';
import { getAvailabilityForFacility } from '../services/availability.service.js';
import { parsePagination } from '../utils/pagination.js';

const MAX_DISCOVERY_RADIUS_KM = 80;

function toCard(facility, origin = null) {
  const point = parseCoordinates(facility.location);
  // Keep full precision for filtering and sorting; round only when sending.
  const distanceKm = origin && point ? haversineKm(origin, point) : null;

  return {
    id: facility._id,
    slug: facility.slug,
    name: facility.name,
    area: facility.address?.area || '',
    city: facility.address?.city || '',
    coverImage: facility.images?.[0]?.url || '',
    sports: facility.sports || [],
    amenities: facility.amenities || [],
    startingPricePaise: facility.startingPricePaise || 0,
    ratingAverage: facility.ratingAverage || 0,
    reviewCount: facility.reviewCount || 0,
    createdAt: facility.createdAt,
    distanceKm,
  };
}

function withDisplayDistance(card) {
  return {
    ...card,
    distanceKm: card.distanceKm === null ? null : roundDistance(card.distanceKm),
  };
}

const cardSorters = {
  nearest: (first, second) =>
    (first.distanceKm ?? Number.POSITIVE_INFINITY) -
    (second.distanceKm ?? Number.POSITIVE_INFINITY),
  recommended: (first, second) =>
    second.ratingAverage - first.ratingAverage ||
    second.reviewCount - first.reviewCount ||
    new Date(second.createdAt) - new Date(first.createdAt),
  rating_desc: (first, second) =>
    second.ratingAverage - first.ratingAverage || second.reviewCount - first.reviewCount,
  price_asc: (first, second) =>
    first.startingPricePaise - second.startingPricePaise ||
    new Date(second.createdAt) - new Date(first.createdAt),
  newest: (first, second) => new Date(second.createdAt) - new Date(first.createdAt),
};

export const listFacilities = asyncHandler(async (req, res) => {
  const {
    search,
    q,
    sport,
    city,
    maxPrice,
    minRating,
    amenities,
    sort = 'recommended',
  } = req.query;

  const query = { status: 'approved' };
  const origin = parseOrigin(req.query);
  const text = search || q;

  if (text) {
    // Discovery search is a facility-name search. Location is handled by the
    // lat/lng origin below, never by matching text against the address, so a
    // city name can never quietly turn into a geography filter.
    query.name = new RegExp(escapeRegex(text), 'i');
  }

  if (sport) query.sports = sport;

  if (city) {
    query['address.city'] = new RegExp(`^${escapeRegex(city)}$`, 'i');
  }

  if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
    query.startingPricePaise = { $lte: Number(maxPrice) * 100 };
  }

  if (minRating !== undefined && minRating !== '' && Number.isFinite(Number(minRating))) {
    query.ratingAverage = { $gte: Number(minRating) };
  }

  if (amenities) {
    const list = String(amenities)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (list.length) query.amenities = { $all: list };
  }

  const sortMap = {
    recommended: { ratingAverage: -1, reviewCount: -1, createdAt: -1 },
    price_asc: { startingPricePaise: 1, createdAt: -1 },
    rating_desc: { ratingAverage: -1, reviewCount: -1, createdAt: -1 },
    newest: { createdAt: -1 },
  };

  const { page: pageNumber, limit: limitNumber, skip } = parsePagination(req.query, {
    defaultLimit: 12,
  });

  // Every location-aware request is filtered to the discovery radius and
  // sorted before pagination, so a distant or coordinate-less venue can never
  // occupy a page slot. The dataset is small, so this stays readable instead
  // of turning into an aggregation pipeline.
  if (origin) {
    const requestedSort = req.query.sort;
    const effectiveSort =
      requestedSort && requestedSort !== 'nearest' ? requestedSort : 'nearest';

    const all = await Facility.find(query).lean();
    const cards = all
      .map((facility) => toCard(facility, origin))
      .filter(
        (card) =>
          card.distanceKm !== null && card.distanceKm <= MAX_DISCOVERY_RADIUS_KM
      )
      .sort(cardSorters[effectiveSort] || cardSorters.nearest)
      .map(withDisplayDistance);

    res.json({
      data: cards.slice(skip, skip + limitNumber),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total: cards.length,
        pages: Math.max(1, Math.ceil(cards.length / limitNumber)),
      },
    });
    return;
  }

  const [facilities, total] = await Promise.all([
    Facility.find(query)
      .sort(sortMap[sort] || sortMap.recommended)
      .skip(skip)
      .limit(limitNumber)
      .lean(),
    Facility.countDocuments(query),
  ]);

  res.json({
    data: facilities.map((facility) => withDisplayDistance(toCard(facility, null))),
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  });
});

export const getFacility = asyncHandler(async (req, res) => {
  const facilityDocument = await Facility.findOne({
    slug: req.params.slug,
    status: 'approved',
  }).populate('host', 'name');

  if (!facilityDocument) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  // The same Haversine helper the discovery list uses, so the detail page and
  // the cards can never disagree about a distance.
  const facility = Facility.toCanonical(facilityDocument);
  const origin = parseOrigin(req.query);
  const point = parseCoordinates(facility.location);
  const distanceKm =
    origin && point ? roundDistance(haversineKm(origin, point)) : null;

  const [courts, reviews] = await Promise.all([
    Court.find({ facility: facility._id, isActive: true })
      .sort({ name: 1 })
      .lean(),
    Review.find({ facility: facility._id })
      .populate('customer', 'name')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
  ]);

  const mappedReviews = reviews.map((review) => ({
    id: review._id,
    rating: review.rating,
    comment: review.comment,
    customerName: reviewDisplayName(review.customer?.name),
    createdAt: review.createdAt,
  }));

  res.json({
    data: {
      facility: {
        ...facility,
        distanceKm,
        courts,
      },
      reviews: mappedReviews,
    },
  });
});

export const getAvailability = asyncHandler(async (req, res) => {
  const { date } = req.query;

  if (!isValidDateString(date)) {
    throw new AppError(
      'Provide a date in YYYY-MM-DD format',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (!isWithinBookingWindow(date)) {
    throw new AppError(
      'Bookings are available from today up to 30 days ahead',
      422,
      'BUSINESS_RULE_VIOLATION'
    );
  }

  const facility = await Facility.findOne({
    _id: req.params.id,
    status: 'approved',
  }).lean();

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  if (!facility.openDays.includes(istDayOfWeek(date))) {
    throw new AppError('The facility is closed on this day', 422, 'BUSINESS_RULE_VIOLATION');
  }

  const courts = await getAvailabilityForFacility(facility, date);

  res.json({
    data: {
      date,
      openingTime: facility.openingTime,
      closingTime: facility.closingTime,
      courts,
    },
  });
});

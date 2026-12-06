import Facility from '../models/Facility.js';
import AppError from './AppError.js';

/**
 * Loads a facility only when it belongs to the signed-in host. Callers get the
 * same 404 for "missing" and "someone else's", so facility ids are not
 * enumerable across accounts.
 */
export async function findHostFacility(facilityId, user) {
  const facility = await Facility.findOne({
    _id: facilityId,
    ...Facility.ownedBy(user._id),
  });

  if (!facility) {
    throw new AppError('Facility not found', 404, 'NOT_FOUND');
  }

  return facility;
}

export function isFacilityHost(facility, user) {
  if (!facility || !user?._id) return false;
  const host = facility.host || facility.owner;
  if (!host) return false;
  const hostId = host._id || host;
  return hostId.toString() === user._id.toString();
}

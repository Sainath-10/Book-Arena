import { Router } from 'express';
import {
  getAvailability,
  getFacility,
  listFacilities,
} from '../controllers/facility.controller.js';
import { listFacilityReviews } from '../controllers/review.controller.js';

const router = Router();

router.get('/', listFacilities);
router.get('/:id/availability', getAvailability);
router.get('/:id/reviews', listFacilityReviews);
router.get('/:slug', getFacility);

export default router;

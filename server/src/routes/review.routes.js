import { Router } from 'express';
import { createReview } from '../controllers/review.controller.js';
import { allowRoles, protect } from '../middleware/auth.js';

const router = Router();

router.post('/', protect, allowRoles('customer', 'host'), createReview);

export default router;

import { Router } from 'express';
import {
  cancelBooking,
  confirmBooking,
  createBooking,
  getBooking,
  listMyBookings,
} from '../controllers/booking.controller.js';
import { allowRoles, protect } from '../middleware/auth.js';

const router = Router();

router.post('/', protect, allowRoles('customer', 'host'), createBooking);
router.get('/', protect, listMyBookings);
router.get('/:id', protect, getBooking);
router.post('/:id/cancel', protect, cancelBooking);
router.post('/:id/confirm', protect, allowRoles('customer', 'host'), confirmBooking);

export default router;

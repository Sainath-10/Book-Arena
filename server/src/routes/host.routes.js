import { Router } from 'express';
import { cancelBooking } from '../controllers/booking.controller.js';
import { getHostDashboard } from '../controllers/host.dashboard.controller.js';
import {
  createFacility,
  deleteFacility,
  getHostFacility,
  listHostFacilities,
  submitFacility,
  updateFacility,
} from '../controllers/host.facility.controller.js';
import {
  createCourt,
  deleteCourt,
  listCourts,
  updateCourt,
} from '../controllers/host.court.controller.js';
import { listHostBookings } from '../controllers/host.booking.controller.js';
import { allowRoles, protect } from '../middleware/auth.js';

const router = Router();

router.use(protect, allowRoles('host'));

router.get('/dashboard', getHostDashboard);

router.get('/facilities', listHostFacilities);
router.post('/facilities', createFacility);
router.get('/facilities/:id', getHostFacility);
router.patch('/facilities/:id', updateFacility);
router.delete('/facilities/:id', deleteFacility);
router.post('/facilities/:id/submit', submitFacility);

router.get('/facilities/:id/courts', listCourts);
router.post('/facilities/:id/courts', createCourt);
router.patch('/facilities/:id/courts/:courtId', updateCourt);
router.delete('/facilities/:id/courts/:courtId', deleteCourt);

router.get('/bookings', listHostBookings);
router.post('/bookings/:id/cancel', cancelBooking);

export default router;

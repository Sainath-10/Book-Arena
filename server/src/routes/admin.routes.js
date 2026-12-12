import { Router } from 'express';
import { getAdminDashboard } from '../controllers/admin.dashboard.controller.js';
import {
  listAdminFacilities,
  getAdminFacility,
  approveFacility,
  rejectFacility,
  suspendFacility,
} from '../controllers/admin.facility.controller.js';
import {
  listAdminBookings,
  getAdminBooking,
} from '../controllers/admin.booking.controller.js';
import {
  listUsers,
  setUserStatus,
} from '../controllers/admin.user.controller.js';
import { allowRoles, protect } from '../middleware/auth.js';

const router = Router();

router.use(protect, allowRoles('admin'));

router.get('/dashboard', getAdminDashboard);

router.get('/users', listUsers);
router.patch('/users/:id/status', setUserStatus);

router.get('/facilities', listAdminFacilities);
router.get('/facilities/:id', getAdminFacility);
router.post('/facilities/:id/approve', approveFacility);
router.post('/facilities/:id/reject', rejectFacility);
router.post('/facilities/:id/suspend', suspendFacility);

router.get('/bookings', listAdminBookings);
router.get('/bookings/:id', getAdminBooking);

export default router;

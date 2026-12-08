import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  login,
  logout,
  logoutAll,
  me,
  refresh,
  register,
} from '../controllers/auth.controller.js';
import { protect } from '../middleware/auth.js';
import { env } from '../config/env.js';

const router = Router();

function limiter(max, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    // Local development would otherwise lock itself out after a handful of
    // accounts; production keeps the strict ceiling.
    max: env.isProduction ? max : Math.max(max, 100),
    standardHeaders: true,
    legacyHeaders: false,
    message: { message, code: 'RATE_LIMITED' },
  });
}

// Credential endpoints are the brute-force surface, so they are stricter than
// the rest of the API and never reveal which half of the pair was wrong.
const loginLimiter = limiter(10, 'Too many sign-in attempts. Please try again in a few minutes.');
const registerLimiter = limiter(20, 'Too many attempts. Please try again in a few minutes.');
const refreshLimiter = limiter(120, 'Too many session refreshes. Please try again shortly.');

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/refresh', refreshLimiter, refresh);
router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);
router.get('/me', protect, me);

export default router;

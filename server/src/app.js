import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { uploadsDir } from './controllers/upload.controller.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import facilityRoutes from './routes/facility.routes.js';
import hostRoutes from './routes/host.routes.js';
import reviewRoutes from './routes/review.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import userRoutes from './routes/user.routes.js';
import errorHandler from './middleware/error.js';
import notFound from './middleware/notFound.js';

const app = express();
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const publicAssetsDir = path.resolve(currentDir, '../public');

// Behind a proxy, req.ip must come from the forwarded header; with no proxy it
// must not, or a client could spoof its IP. `env.trustProxy` encodes that choice
// (1 hop in production, nothing in local development).
app.set('trust proxy', env.trustProxy);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

function getAllowedOrigins() {
  const origins = new Set(
    env.clientUrl
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return origins;
}

/**
 * CSRF defence for cookie-based auth. Browsers attach Origin to every
 * state-changing request, so requests from an unknown origin are rejected.
 */
function isAllowedOrigin(origin) {
  try {
    const url = new URL(origin);
    if (getAllowedOrigins().has(url.origin)) return true;
    if (!env.isProduction) {
      return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    }
    return false;
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.headers.origin;
  if (!origin || isAllowedOrigin(origin)) return next();

  return res.status(403).json({
    message: 'Request blocked by cross-site protection. Reload the app and try again.',
    code: 'CSRF_BLOCKED',
  });
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// A coarse ceiling for the whole API. The credential endpoints carry their own,
// much stricter limits in auth.routes.js; this one just stops a single client
// from hammering the catalogue or the booking endpoint.
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.isProduction ? 300 : 5000,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      message: 'Too many requests. Please slow down and try again.',
      code: 'RATE_LIMITED',
    },
  })
);

if (!env.isProduction) {
  app.use(morgan('dev'));
}

fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));
// The bundled cover is served by the API too, so an API response that includes
// it is usable by a mobile or third-party client without a separate frontend
// asset host.
app.use('/images', express.static(path.join(publicAssetsDir, 'images')));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/facilities', facilityRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/host', hostRoutes);
// Compatibility alias for integrations that still call the previous namespace.
// It mounts the same router and therefore the same host-only authorisation.
app.use('/api/owner', hostRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/uploads', uploadRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

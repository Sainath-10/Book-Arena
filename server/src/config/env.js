import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const jwtSecret =
  process.env.JWT_SECRET ||
  (isProduction ? '' : 'dev-only-bookarena-secret-change-me');

if (!jwtSecret) {
  throw new Error('JWT_SECRET is required in production.');
}

/**
 * How many reverse-proxy hops express should trust when reading the client IP.
 *
 * Trusting X-Forwarded-For unconditionally lets anyone who can reach the server
 * directly forge their IP, which would make the login rate limits meaningless.
 * One hop is the right default in production (a single load balancer); local
 * development has no proxy, so nothing is trusted and the socket IP is used.
 */
function resolveTrustProxy() {
  const raw = process.env.TRUST_PROXY;

  if (raw === undefined || raw === '') return isProduction ? 1 : false;
  if (raw === 'true') return 1;
  if (raw === 'false') return false;

  const hops = Number(raw);
  return Number.isInteger(hops) && hops >= 0 ? hops : false;
}

const defaultClientUrl = process.env.VERCEL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'localhost:5173'}`
  : 'http://localhost:5173';

export const env = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT || 5000),
  trustProxy: resolveTrustProxy(),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret,
  // Access tokens are deliberately short-lived; the refresh cookie carries the
  // long-lived session.
  accessTokenTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTokenDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 7),
  clientUrl: process.env.CLIENT_URL || defaultClientUrl,
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@bookarena.dev',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
  adminName: process.env.ADMIN_NAME || 'Book Arena Admin',
};

export const hasCloudinary = Boolean(
  env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
);

import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { expirePendingBookings } from './services/availability.service.js';
import { BOOKING_EXPIRY_SWEEP_MS } from './utils/constants.js';

async function start() {
  await connectDB();

  const server = app.listen(env.port, () => {
    console.log(`[api] Book Arena API listening on http://localhost:${env.port}`);
  });

  // Safety net for bookings that expire while nobody is looking at availability.
  const expiryTimer = setInterval(async () => {
    try {
      const expired = await expirePendingBookings();
      if (expired > 0) {
        console.log(`[jobs] Expired ${expired} pending booking(s)`);
      }
    } catch (error) {
      console.error('[jobs] Pending booking expiry failed', error);
    }
  }, BOOKING_EXPIRY_SWEEP_MS);

  function shutdown(signal) {
    console.log(`[api] ${signal} received, shutting down...`);
    clearInterval(expiryTimer);
    server.close(() => process.exit(0));
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('[api] Failed to start', error);
  process.exit(1);
});

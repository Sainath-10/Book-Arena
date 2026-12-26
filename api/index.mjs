import app from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

export default async function handler(req, res) {
  if (!req.url?.startsWith('/api/health')) {
    try {
      await connectDB();
    } catch (error) {
      console.error('[api] Database connection failed', error);
      return res.status(500).json({
        message: error?.message || 'Database connection failed.',
        code: 'DB_CONNECTION_ERROR',
      });
    }
  }

  return app(req, res);
}

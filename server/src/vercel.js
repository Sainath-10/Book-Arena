import express from 'express';
import app from './app.js';
import { connectDB } from './config/db.js';

const vercelApp = express();

vercelApp.use(async (req, res, next) => {
  if (req.path === '/api/health') return next();
  try {
    await connectDB();
    return next();
  } catch (error) {
    console.error('[api] Database connection failed', error);
    return res.status(500).json({
      message: error?.message || 'Database connection failed.',
      code: 'DB_CONNECTION_ERROR',
    });
  }
});

vercelApp.use(app);

export default vercelApp;

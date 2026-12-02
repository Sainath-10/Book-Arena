import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error(
      'MONGODB_URI is missing. Add it to server/.env (see server/.env.example).'
    );
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri);
  console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

import mongoose from 'mongoose';
import { env } from './env.js';

let connectionPromise = null;

export async function connectDB() {
  if (!env.mongoUri) {
    throw new Error(
      'MONGODB_URI is missing. Add it to server/.env (see server/.env.example).'
    );
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose
      .connect(env.mongoUri)
      .then((conn) => {
        console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
        return conn;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  await connectionPromise;
  return mongoose.connection;
}

export async function disconnectDB() {
  connectionPromise = null;
  await mongoose.disconnect();
}

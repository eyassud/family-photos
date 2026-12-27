import "server-only";
import mongoose, { type Mongoose } from "mongoose";

// Kept on globalThis so hot reloads reuse the connection pool instead of
// opening a new one each time this module is re-evaluated.
const globalForMongoose = globalThis as typeof globalThis & {
  mongooseConnection?: Promise<Mongoose>;
};

/** Connects to MongoDB, or returns the existing shared connection. */
export function connectToDatabase(): Promise<Mongoose> {
  globalForMongoose.mongooseConnection ??= connect().catch((error) => {
    // Forget the failed attempt so the next call can retry.
    globalForMongoose.mongooseConnection = undefined;
    throw error;
  });

  return globalForMongoose.mongooseConnection;
}

async function connect(): Promise<Mongoose> {
  // Read here rather than at import so builds don't need a database.
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. See .env.example.");
  }

  return mongoose.connect(uri, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 5000,
  });
}

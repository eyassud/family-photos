import "server-only";
import { createHmac } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { LoginAttemptModel } from "@/lib/db/models/login-attempt";

const WINDOW_MS = 15 * 60 * 1000;

/** Counts one attempt. Returns false once `limit` is passed in this window. */
export async function countAttempt(
  name: string,
  limit: number,
): Promise<boolean> {
  await connectToDatabase();
  const window = currentWindow();
  const attempt = await LoginAttemptModel.findOneAndUpdate(
    { key: attemptKey(name, window) },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((window + 1) * WINDOW_MS) },
    },
    { upsert: true, returnDocument: "after" },
  );
  return attempt.count <= limit;
}

/** Takes back an attempt that turned out to be a successful login. */
export async function uncountAttempt(name: string): Promise<void> {
  await connectToDatabase();
  await LoginAttemptModel.updateOne(
    { key: attemptKey(name, currentWindow()) },
    { $inc: { count: -1 } },
  );
}

function currentWindow(): number {
  return Math.floor(Date.now() / WINDOW_MS);
}

// Keyed hash, so the collection never holds emails or IP addresses.
function attemptKey(name: string, window: number): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set. See .env.example.");
  }
  return createHmac("sha256", secret).update(`${name}:${window}`).digest("hex");
}

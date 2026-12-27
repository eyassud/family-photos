import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { SessionModel } from "@/lib/db/models/session";

const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** Starts a session and returns its token, which is not stored anywhere. */
export async function createSession(userId: string): Promise<string> {
  await connectToDatabase();
  const token = randomBytes(32).toString("hex");
  await SessionModel.create({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
  });
  return token;
}

export async function isSessionActive(
  userId: string,
  token: string,
): Promise<boolean> {
  await connectToDatabase();
  const session = await SessionModel.exists({
    userId,
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  return session !== null;
}

export async function deleteSession(token: string): Promise<void> {
  await connectToDatabase();
  await SessionModel.deleteOne({ tokenHash: hashToken(token) });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

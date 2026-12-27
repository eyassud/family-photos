import "server-only";
import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models/user";
import { logEvent } from "@/lib/log-event";
import { failed, invalid, type ActionResult } from "@/lib/validation/result";
import { loginInput, signupInput } from "@/lib/validation/users";
import { countAttempt, uncountAttempt } from "./login-attempts";

// This file runs before there is a session. Never call it from pages.

// Argon2id is the library's default. These are the OWASP minimums.
const HASH_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

const MAX_SIGNUPS_PER_IP = 10;

/** Creates an account. The caller logs the person in afterwards. */
export async function createUser(
  input: unknown,
  ip: string,
): Promise<ActionResult> {
  const parsed = signupInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  if (!(await countAttempt(`signup:${ip}`, MAX_SIGNUPS_PER_IP))) {
    logEvent("signup-limited");
    return failed(
      "Too many accounts have been created from your network. Try again in 15 minutes.",
    );
  }

  const { name, email, password } = parsed.data;
  const passwordHash = await hash(password, HASH_OPTIONS);
  await connectToDatabase();
  try {
    const user = await UserModel.create({ name, email, passwordHash });
    logEvent("signup", String(user._id));
  } catch (error) {
    // The unique index decides, since checking first could race.
    if (isDuplicateKey(error)) {
      return failed("An account with this email already exists.", "email");
    }
    throw error;
  }
  return { ok: true };
}

/** Returns the user's ID if the email and password match, or null. */
export async function verifyCredentials(
  input: unknown,
  ip: string,
): Promise<{ id: string } | null> {
  const parsed = loginInput.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;

  // Stops at the first limit passed, so one person's blocked attempts don't
  // use up the email's limit and lock out its owner everywhere.
  const limits: [name: string, limit: number][] = [
    [`login:${email}:${ip}`, 5],
    [`login-ip:${ip}`, 20],
    [`login-email:${email}`, 50],
  ];
  const now = Date.now();
  for (const [name, limit] of limits) {
    if (!(await countAttempt(name, limit, now))) {
      logEvent("login-limited");
      return null;
    }
  }

  await connectToDatabase();
  const user = await UserModel.findOne({ email })
    .select("+passwordHash")
    .lean<{ _id: Types.ObjectId; passwordHash: string }>();
  // Always check a hash, so timing doesn't show which emails have accounts.
  const matches = await verify(
    user?.passwordHash ?? (await getDummyHash()),
    password,
  );
  const id = user ? String(user._id) : undefined;
  if (!id || !matches) {
    logEvent("login-failed", id);
    return null;
  }

  // Only failed attempts count towards the limits.
  await Promise.all(limits.map(([name]) => uncountAttempt(name, now)));
  logEvent("login", id);
  return { id };
}

let dummyHash: Promise<string> | undefined;

function getDummyHash(): Promise<string> {
  dummyHash ??= hash(randomBytes(32), HASH_OPTIONS).catch((error) => {
    dummyHash = undefined; // Let the next login try again.
    throw error;
  });
  return dummyHash;
}

function isDuplicateKey(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === 11000;
}

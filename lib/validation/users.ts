import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 5;
const MAX_PASSWORD_LENGTH = 128;

// For input that isn't an object at all, which the forms never send.
const UNREADABLE =
  "We couldn't read what was sent. Reload the page and try again.";

const email = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter your email address.", abort: true })
  .max(254, { error: "Use an email address of 254 characters or fewer." })
  .pipe(
    z.email({ error: "Enter a full email address, like sam@example.com." }),
  );

export const signupInput = z.object(
  {
    name: z
      .string({ error: "Enter your name." })
      .trim()
      .min(1, { error: "Enter your name." })
      .max(100, { error: "Use 100 characters or fewer for your name." }),
    email,
    // Never trimmed: spaces are part of the password.
    password: z
      .string({ error: "Enter a password." })
      .min(MIN_PASSWORD_LENGTH, {
        error: `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`,
      })
      .max(MAX_PASSWORD_LENGTH, {
        error: `Use ${MAX_PASSWORD_LENGTH} characters or fewer for your password.`,
      }),
  },
  { error: UNREADABLE },
);

export type SignupInput = z.infer<typeof signupInput>;

// Doesn't mention the signup rules, which would help someone guessing.
export const loginInput = z.object(
  {
    email,
    password: z
      .string({ error: "Enter your password." })
      .min(1, { error: "Enter your password." })
      .max(MAX_PASSWORD_LENGTH, { error: "Email or password is incorrect." }),
  },
  { error: UNREADABLE },
);

export type LoginInput = z.infer<typeof loginInput>;

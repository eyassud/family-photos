import "server-only";

type AuthEvent =
  | "login"
  | "login-failed"
  | "login-limited"
  | "signup"
  | "signup-limited";

/** Logs an account event. Never add emails, IP addresses or tokens. */
export function logEvent(event: AuthEvent, userId?: string) {
  console.info({ event, userId });
}

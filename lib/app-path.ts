import "server-only";

const DEFAULT_PATH = "/app/photos";

/** Where to go after login: a page under /app on this site, or the default. */
export function appPath(callbackUrl: unknown): string {
  if (typeof callbackUrl !== "string" || !callbackUrl) return DEFAULT_PATH;

  const base = process.env.AUTH_URL ?? "http://localhost:3000";
  if (!URL.canParse(callbackUrl, base)) return DEFAULT_PATH;

  const { origin, pathname, search } = new URL(callbackUrl, base);
  const isAppPage = pathname === "/app" || pathname.startsWith("/app/");
  return origin === new URL(base).origin && isAppPage
    ? pathname + search
    : DEFAULT_PATH;
}

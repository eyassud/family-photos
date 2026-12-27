import "server-only";

/**
 * The visitor's IP address, for limiting attempts. Trustworthy only if the
 * host's proxy sets this header itself.
 */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

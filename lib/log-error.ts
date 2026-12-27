import "server-only";

/**
 * Logs where an error happened, without its message. Database errors can
 * contain what someone typed, such as their email.
 */
export function logError(source: string, error: unknown) {
  const details = error instanceof Error ? error : undefined;
  console.error({
    source,
    name: details?.name ?? typeof error,
    code: details && "code" in details ? details.code : undefined,
    digest: details && "digest" in details ? details.digest : undefined,
    // The first lines repeat the message, so keep only the locations.
    stack: details?.stack?.split("\n").filter((line) => /^\s+at /.test(line)),
  });
}

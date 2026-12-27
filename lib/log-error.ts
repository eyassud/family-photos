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
    stack: details && locations(details),
  });
}

// Matches "at save (/app/file.js:1:2)" and "at JSON.parse (<anonymous>)".
const LOCATION = /^\s+at .*(:\d+:\d+\)?|\((<anonymous>|native|index \d+)\))$/;

/** The stack's code locations, without the message it starts with. */
function locations({ message, stack = "" }: Error): string[] {
  const start = stack.indexOf(message);
  const trace = start < 0 ? stack : stack.slice(start + message.length);
  return trace.split("\n").filter((line) => LOCATION.test(line));
}

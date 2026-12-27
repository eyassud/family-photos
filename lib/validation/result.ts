import type { ZodError } from "zod";

export type Problem = { field?: string; message: string };
export type Failure = { ok: false; problems: Problem[] };
export type ActionResult = { ok: true } | Failure;

/** A problem with the whole request, or with one named field. */
export function failed(message: string, field?: string): Failure {
  return { ok: false, problems: [{ field, message }] };
}

/** Turns a Zod error into problems, keeping the first for each field. */
export function invalid(error: ZodError): Failure {
  const byField = new Map<string | undefined, Problem>();
  for (const issue of error.issues) {
    // No path means the problem is with the whole input.
    const field = issue.path.length > 0 ? String(issue.path[0]) : undefined;
    if (!byField.has(field)) {
      byField.set(field, { field, message: issue.message });
    }
  }
  return { ok: false, problems: [...byField.values()] };
}

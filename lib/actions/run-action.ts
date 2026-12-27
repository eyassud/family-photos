import "server-only";
import { unstable_rethrow } from "next/navigation";
import { logError } from "@/lib/log-error";
import { failed, type ActionResult } from "@/lib/validation/result";

/** Runs a Server Action's work, turning unexpected errors into a message. */
export async function runAction(
  work: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await work();
  } catch (error) {
    // redirect() and notFound() work by throwing. Let Next.js handle them.
    unstable_rethrow(error);
    logError("action", error);
    return failed("Something went wrong on our side. Try again.");
  }
}

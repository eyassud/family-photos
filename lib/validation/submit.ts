import { unstable_rethrow } from "next/navigation";
import { failed, type ActionResult } from "./result";

/** Runs a Server Action, reporting a failure to reach the server. */
export async function submit(
  action: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return failed(
      "We couldn't reach the server. Check your connection and try again. If it keeps happening, reload the page.",
    );
  }
}

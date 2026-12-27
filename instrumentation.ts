import type { Instrumentation } from "next";
import { logError } from "./lib/log-error";

// Ignores the request argument: its headers contain the session cookie.
export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  context,
) => {
  logError(context.routePath, error);
};

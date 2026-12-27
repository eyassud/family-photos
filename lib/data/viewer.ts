import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/auth";

/** The logged-in user's ID, or null. Checked once per request. */
export const getViewerId = cache(async (): Promise<string | null> => {
  // NextAuth creates random values, which must not happen while prerendering.
  await connection();
  return (await auth())?.user?.id ?? null;
});

/** The logged-in user's ID. Sends anyone else to /login. */
export async function requireViewerId(): Promise<string> {
  return (await getViewerId()) ?? redirect("/login");
}

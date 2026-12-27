"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { signIn, signOut } from "@/auth";
import { runAction } from "@/lib/actions/run-action";
import { appPath } from "@/lib/app-path";
import { clientIp } from "@/lib/client-ip";
import { createUser } from "@/lib/data/users";
import { failed, type ActionResult } from "@/lib/validation/result";

export async function login(formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    try {
      await signIn("credentials", {
        email: formData.get("email"),
        password: formData.get("password"),
        redirectTo: appPath(formData.get("callbackUrl")),
      });
    } catch (error) {
      if (error instanceof AuthError && error.type === "CredentialsSignin") {
        return failed("Email or password is incorrect.");
      }
      throw error; // Includes the redirect after a successful login.
    }
    return { ok: true };
  });
}

export async function signup(formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const email = formData.get("email");
    const password = formData.get("password");
    const result = await createUser(
      { name: formData.get("name"), email, password },
      clientIp(await headers()),
    );
    if (!result.ok) return result;

    try {
      await signIn("credentials", {
        email,
        password,
        redirectTo: appPath(null),
      });
    } catch (error) {
      if (error instanceof AuthError) {
        return failed(
          "Your account was created, but we couldn't log you in. Go to the login page to log in.",
        );
      }
      throw error; // Includes the redirect after a successful login.
    }
    return { ok: true };
  });
}

/** The browser must then load /login itself, to clear pages it kept. */
export async function logout(): Promise<ActionResult> {
  return runAction(async () => {
    await signOut({ redirect: false });
    return { ok: true };
  });
}

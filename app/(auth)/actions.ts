"use server";

import { AuthError } from "next-auth";
import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";
import { signIn, signOut } from "@/auth";
import { runAction } from "@/lib/actions/run-action";
import { appPath } from "@/lib/app-path";
import { clientIp } from "@/lib/client-ip";
import { deleteSession } from "@/lib/data/sessions";
import { createUser } from "@/lib/data/users";
import { failed, invalid, type ActionResult } from "@/lib/validation/result";
import {
  loginInput,
  type LoginInput,
  type SignupInput,
} from "@/lib/validation/users";

export async function login(
  input: LoginInput,
  callbackUrl: string | null,
): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = loginInput.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);

    try {
      await signIn("credentials", {
        ...parsed.data,
        redirectTo: appPath(callbackUrl),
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

export async function signup(input: SignupInput): Promise<ActionResult> {
  return runAction(async () => {
    const result = await createUser(input, clientIp(await headers()));
    if (!result.ok) return result;

    try {
      await signIn("credentials", {
        email: input.email,
        password: input.password,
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
    // signOut hides a failure to delete the session, so delete it first. If
    // that fails, the cookie stays and the person can try again.
    const token = await getToken({
      req: { headers: await headers() },
      secret: process.env.AUTH_SECRET,
      // NextAuth names the cookie differently over HTTPS.
      secureCookie: process.env.AUTH_URL?.startsWith("https:"),
    });
    if (token?.sid) await deleteSession(token.sid);

    await signOut({ redirect: false });
    return { ok: true };
  });
}

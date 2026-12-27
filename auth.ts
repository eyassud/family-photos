import "server-only";
import NextAuth, { AuthError, CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { clientIp } from "./lib/client-ip";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "./lib/data/sessions";
import { verifyCredentials } from "./lib/data/users";
import { logError } from "./lib/log-error";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: (credentials, request) =>
        verifyCredentials(credentials, clientIp(request.headers)),
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      // `user` is only set at login.
      if (user?.id) {
        return { sub: user.id, sid: await createSession(user.id) };
      }
      // Returning null ends the session.
      if (!token.sub || !token.sid) return null;
      return (await isSessionActive(token.sub, token.sid)) ? token : null;
    },
    // Sent to the browser by /api/auth/session, so return only the user ID.
    session: ({ session, token }) => ({
      expires: session.expires,
      user: { id: token.sub! },
    }),
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.sid) {
        await deleteSession(message.token.sid);
      }
    },
  },
  logger: {
    // The default logger prints error messages, which can hold personal data.
    error(error) {
      // Wrong passwords are expected, and logged where they are checked.
      if (error instanceof CredentialsSignin) return;
      const cause = error.cause as { err?: unknown } | undefined;
      // Not `name`, which is shortened in production builds.
      const type = error instanceof AuthError ? error.type : "Error";
      logError(`auth:${type}`, cause?.err ?? error);
    },
  },
});

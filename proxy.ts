import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// The first check only: it reads the cookie, not the database. Pages, actions
// and route handlers must check the session again. See docs/auth.md.
export default NextAuth(authConfig).auth;

export const config = { matcher: "/app/:path*" };

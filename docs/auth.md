# Authentication and access control

How people sign up, log in and stay logged in, and how the app keeps each person's data to themselves. Signup, login, logout and the protection of `/app` are built. Photos and families are not, so the examples that use them are still a plan.

NextAuth handles login, session cookies and CSRF protection. Our own code decides what a logged-in user may see or change.

## 1. Rules

1. **Everything under `/app/*` requires login.** There are no exceptions; public pages live outside `/app`.
2. **Anything private lives under `/app`**, including route handlers that serve photo files.
3. **The proxy is not the security check.** Every page, Server Action and route handler checks the session again on the server.
4. **The user ID comes only from the session**, never from a form field, URL, header or function argument sent by the browser.
5. **Every query includes the user's ID in its filter**, so the database never returns or changes someone else's document.
6. **Only `lib/data/` queries models**, and only `lib/data/viewer.ts` calls `auth()`.
7. **"Not yours" looks the same as "doesn't exist."** Return a 404 or the same `Empty` state for both.

A request passes four checks. Each one must hold even if the one before it is skipped.

| Layer | Where | What it stops |
| --- | --- | --- |
| 1. Proxy | `proxy.ts` | Visitors with no valid session cookie |
| 2. Session check | `lib/data/viewer.ts` | Logged-out, expired and revoked sessions |
| 3. Ownership filter | `lib/data/*` | Access to other people's data |
| 4. Model rules | `lib/db/plugins/`, schemas | Queries that forgot a filter, and changes of owner |

## 2. Setup

```bash
npm install --save-exact next-auth@5.0.0-beta.32
npm install @node-rs/argon2 zod
```

NextAuth 5 is still a beta, so pin the exact version and read the release notes before upgrading.

Add to `.env.example`, without real values:

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Encrypts session cookies. Generate with `openssl rand -base64 33`, and use a different one in each environment. |
| `AUTH_URL` | The site's address, such as `http://localhost:3000`. In production it must start with `https://`, which turns on `Secure` cookies. |

Without `AUTH_URL`, a production server rejects every session with an `UntrustedHost` error. Neither variable is needed for builds. Never prefix them with `NEXT_PUBLIC_`.

| File | Contents |
| --- | --- |
| `auth.config.ts` | Settings shared with the proxy. No database imports. |
| `auth.ts` | Full NextAuth setup: exports `handlers`, `auth`, `signIn`, `signOut` |
| `proxy.ts` | Redirects visitors without a session |
| `app/api/auth/[...nextauth]/route.ts` | `export const { GET, POST } = handlers;` |
| `app/(auth)/actions.ts` | `login`, `signup` and `logout` Server Actions |
| `lib/data/viewer.ts` | `getViewerId()` and `requireViewerId()` |
| `lib/data/profile.ts` | `getProfile()`: the logged-in user's own name and email |
| `lib/data/sessions.ts` | Create, check and delete sessions |
| `lib/data/users.ts` | Check a password, create an account |
| `lib/data/login-attempts.ts` | Count and limit login and signup attempts |
| `lib/db/models/login-attempt.ts` | The `LoginAttempt` model |

## 3. Sessions

NextAuth only supports JWT sessions for email and password login. A JWT alone can't be cancelled before it expires, so each one is tied to a document in the existing `Session` collection:

1. At login, create a random token. Store its SHA-256 hash in MongoDB and put the token in the JWT.
2. Whenever a session is read, look up the hash. If it is missing or expired, the session is over.
3. To log someone out, delete the document. A copied cookie then stops working too.

| Limit | Value | Set by |
| --- | --- | --- |
| Unused session | 7 days | `session.maxAge`; the proxy renews the cookie on each `/app` request |
| Any session | 30 days | `Session.expiresAt`, never extended |

The JWT holds only the user ID and that token. NextAuth encrypts it and stores it in an `HttpOnly`, `SameSite=Lax` cookie, which is also `Secure` on HTTPS. Keep those defaults. Never put names, emails or permissions in the JWT, because they go stale.

```ts
// auth.config.ts
import type { NextAuthConfig } from "next-auth";

// Shared with proxy.ts, so it must not import the database.
export const authConfig = {
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  providers: [],
  callbacks: {
    authorized: ({ auth }) => Boolean(auth?.user),
  },
} satisfies NextAuthConfig;
```

```ts
// auth.ts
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
```

```ts
// types/next-auth.d.ts
import "next-auth/jwt";

declare module "next-auth/jwt" {
  interface JWT {
    /** Random session token. Only its hash is stored in MongoDB. */
    sid?: string;
  }
}
```

- `isSessionActive` must filter by `userId`, `tokenHash` and `expiresAt: { $gt: new Date() }`. MongoDB can take a minute or more to remove expired sessions.
- Never copy data from the `jwt` callback's `session` argument into the token. The browser controls it.
- If the database is down, session checks fail and nobody gets in. Keep it that way. NextAuth treats the failure as logged out, so people see `/login` rather than an error page. Their cookie still works once the database is back.

**Delete all of a user's sessions** when their password changes or their account is deleted. After a password change, log the current browser in again.

## 4. Protecting `/app/*`

### Proxy

```ts
// proxy.ts
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = { matcher: "/app/:path*" };
```

New pages under `/app` are covered automatically. Visitors go to `/login?callbackUrl=…`.

- The proxy only checks that the cookie is genuine and unexpired. It doesn't query the database, so a revoked session passes this layer and is stopped by the next one.
- **Don't redirect logged-in users away from `/login` in the proxy.** With a revoked session, the proxy and the page would redirect to each other forever. The login page does it instead, using `getViewerId()`.

### Session check

```ts
// lib/data/viewer.ts
import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/auth";

/** The logged-in user's ID, or null. Checked once per request. */
export const getViewerId = cache(async () => {
  // NextAuth creates random values, which must not happen while prerendering.
  await connection();
  return (await auth())?.user?.id ?? null;
});

/** The logged-in user's ID. Sends anyone else to /login. */
export async function requireViewerId(): Promise<string> {
  return (await getViewerId()) ?? redirect("/login");
}
```

| Entry point | What to do |
| --- | --- |
| Page | Call `requireViewerId()`, directly or through `lib/data/`, in a component inside `<Suspense>` |
| Layout | Never rely on it for access: layouts don't run again on every navigation |
| Server Action | Call a `lib/data/` function that checks the session. Actions can be called directly, without opening the page. |
| Route handler | Call `getViewerId()` and return 401 when it is null |
| Client Component | Hiding a button is for clarity, not security |

- **The static shell is public.** Nothing private may render outside `<Suspense>`.
- **Don't cache private data** with `use cache` or `use cache: private`. A wrong key could show it to someone else, and a cached copy outlives the session.
- **Photo files** are served by a route handler under `/app` that runs the same checks as the photo page, with `Cache-Control: private, no-cache`. Never expose `storageKey` or a permanent public URL.
- **Change data with Server Actions**, which reject requests from other sites. Route handlers don't, so keep them read-only. See [data-mutations.md](data-mutations.md).

## 5. Users and their own data

A user can only read and change their own data. The one exception is a photo its owner has shared with a family, which that family's members can view but not change.

| Data | Who can read it | Who can change it |
| --- | --- | --- |
| Account, sessions | That user | That user |
| Photo | Its owner, and members of families it is shared with | Its owner |
| Family | Its members | Its owner; a member can only leave |

Members see each other's names, but not email addresses.

### On the server

Every exported function in `lib/data/` starts by getting the viewer, then validates its input, then queries with the viewer's ID in the filter. It never accepts a user ID from its caller. Only the login code in `sessions.ts` and `users.ts` differs, because it runs before there is a session; never call it from pages.

```ts
// lib/data/photos.ts
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);

export async function getPhoto(photoId: unknown) {
  const viewerId = await requireViewerId();
  const id = objectId.safeParse(photoId);
  if (!id.success) return null;

  await connectToDatabase();
  const families = await FamilyModel.find({ "members.userId": viewerId })
    .select("_id")
    .lean();
  const familyIds = families.map(({ _id }) => _id);
  const photo = await PhotoModel.findOne({
    _id: id.data,
    $or: [{ ownerId: viewerId }, { familyIds: { $in: familyIds } }],
  }).lean();
  if (!photo) return null;

  const isOwner = String(photo.ownerId) === viewerId;
  const viewerFamilies = new Set(familyIds.map(String));
  return {
    id: String(photo._id),
    caption: photo.caption ?? null,
    isOwner,
    // Members only learn about the families they are in.
    familyIds: photo.familyIds
      .map(String)
      .filter((familyId) => isOwner || viewerFamilies.has(familyId)),
  };
}

export async function updateCaption(
  photoId: unknown,
  input: unknown,
): Promise<ActionResult> {
  const viewerId = await requireViewerId();
  const id = objectId.safeParse(photoId);
  if (!id.success) return failed("This photo is no longer available.");
  const parsed = captionInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  await connectToDatabase();
  const result = await PhotoModel.updateOne(
    { _id: id.data, ownerId: viewerId },
    { $set: { caption: parsed.data.caption } },
  );
  return result.matchedCount === 1
    ? { ok: true }
    : failed("This photo is no longer available.");
}
```

`ActionResult`, `failed`, `invalid` and schemas such as `captionInput` are described in [errors-and-validation.md](errors-and-validation.md). [data-mutations.md](data-mutations.md) covers how changes are made.

- **Put ownership in the write's own filter.** Don't load a document, compare owners, then write by `_id` alone.
- **Validate that IDs are strings.** Server Action arguments can be objects, and `{ "$ne": null }` used as an ID would match other documents.
- **Return plain objects with chosen fields**, never whole documents.
- **Sharing** must also check that the viewer belongs to the family.

### In the database

MongoDB can't tell our users apart: the app connects with one account and MongoDB has no built-in row-level security. "Database level" here means the filter inside each query, backed by rules on every model:

| Protection | What it does |
| --- | --- |
| `requireScope` | Throws if a query has no filter on a field such as `ownerId` or `familyIds` |
| `immutable` owner fields and `safeUpdates` | Stop updates from changing who owns something |
| `strictQuery: "throw"` | Rejects misspelled filter fields, which could otherwise widen a query |
| Unique indexes | One account per email; one session per token |

**`requireScope` proves that a filter exists, not that it holds the right user.** That is why rule 4 matters. These protections are part of Mongoose, so never use `Model.collection` or the MongoDB driver directly for user data, and review every `$lookup` by hand.

In production, also:

- Give the app its own MongoDB user with `readWrite` on this database only. Use a separate user to create indexes.
- Require authentication and TLS, and don't expose the database to the internet.

## 6. Signup, login and logout

### Passwords

- Hash with Argon2id using at least 19 MiB of memory, 2 passes and 1 thread (the OWASP minimum).
- Accept 5 to 128 characters, spaces included. Don't trim passwords or require particular character types.
- **Review the 5-character minimum before launch.** It was lowered from 15 on 27 December 2026 by the project owner's decision. Passwords this short are easy to guess, and quick to crack if the database leaks.
- Never log a password, hash or session token, or return one from a function outside the login code.

### Signup

1. Validate name, email and password on the server with Zod.
2. Hash the password and create the user. Let the unique index catch duplicate emails (error code `11000`) rather than checking first, which can race.
3. Log in through `signIn` and go to `/app/photos`.

For a duplicate email, show "An account with this email already exists." This reveals that the address is registered, which can't be avoided without [email verification](#8-out-of-scope-for-now).

### Login

`verifyCredentials` returns `{ id }` or `null`. Select the hash explicitly with `.select("+passwordHash")`. When the email is unknown, check the password against a dummy hash anyway, so response time doesn't reveal which emails are registered.

```ts
// app/(auth)/actions.ts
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
```

- The action checks the input's shape before calling `signIn`; `verifyCredentials` checks it again, because NextAuth's own login address skips the action.
- The login form reads `callbackUrl` from the page's address when it is submitted. `appPath()` in `lib/app-path.ts` accepts only pages under `/app` on our own site. NextAuth's default `redirect` callback is a second check; don't replace it.

### Limiting attempts

Failed logins are counted in MongoDB, in the same database as everything else. That is the local MongoDB for now.

| Counted by | Limit per 15 minutes | What it stops |
| --- | --- | --- |
| Email and IP address together | 5 failed logins | Guessing one person's password |
| IP address | 20 failed logins | Trying many accounts from one place |
| Email | 50 failed logins | Guessing one account from many places |
| IP address, counted separately | 10 signups | Bulk account creation |

```ts
// lib/data/login-attempts.ts
import "server-only";
import { createHmac } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { LoginAttemptModel } from "@/lib/db/models/login-attempt";

const WINDOW_MS = 15 * 60 * 1000;

/** Counts one attempt. Returns false once `limit` is passed in its window. */
export async function countAttempt(
  name: string,
  limit: number,
  at = Date.now(),
) {
  await connectToDatabase();
  const window = Math.floor(at / WINDOW_MS);
  const attempt = await LoginAttemptModel.findOneAndUpdate(
    { key: attemptKey(name, window) },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((window + 1) * WINDOW_MS) },
    },
    { upsert: true, returnDocument: "after" },
  );
  return attempt.count <= limit;
}

/** Takes back a successful login. `at` is the time it was counted. */
export async function uncountAttempt(name: string, at: number) {
  await connectToDatabase();
  const window = Math.floor(at / WINDOW_MS);
  await LoginAttemptModel.updateOne(
    { key: attemptKey(name, window) },
    { $inc: { count: -1 } },
  );
}

// Keyed hash, so the collection never holds emails or IP addresses.
function attemptKey(name: string, window: number) {
  return createHmac("sha256", process.env.AUTH_SECRET!)
    .update(`${name}:${window}`)
    .digest("hex");
}
```

- **Check limits inside `verifyCredentials`, not in the login action.** `/api/auth/callback/credentials` also accepts logins and skips the action.
- Count each login limit before checking the password, so attempts sent at the same time can't slip through. Count them in the order above and stop at the first one passed. Otherwise one person's blocked attempts would use up the email's limit and lock out its owner everywhere. After a successful login, call `uncountAttempt` for each, so only failures count. Pass both functions the same time, because the 15-minute window can end during a login.
- Over the limit, return `null` without checking the password. The person sees the usual "Email or password is incorrect."
- The `LoginAttempt` model has `key`, `count` and `expiresAt`. It needs a unique index on `key`, a TTL index on `expiresAt`, and the same plugins as the other models, with `key` as its scope. Add it to `scripts/create-indexes.ts`.
- Take the IP address from `x-forwarded-for` on the `request` passed to `authorize`. In production, the host's proxy must set that header itself, or anyone can fake it.

### Logout

In a Server Action, read the session token from the cookie with `getToken`, delete that session, then call `signOut({ redirect: false })`. NextAuth's `signOut` hides a failure to delete the session, which would leave a copied cookie working. If deletion fails, keep the cookie and show the error so the person can try again.

Then load `/login` from the browser with `window.location.replace("/login")`. The full page load matters: Next.js keeps visited pages in memory, and the next person could otherwise see them.

## 7. Production

- Serve only over HTTPS, with a `Strict-Transport-Security` header.
- Send `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Content-Security-Policy: frame-ancestors 'none'` on every page.
- Keep secrets in the host's secret store. Changing `AUTH_SECRET` logs everyone out, so do it if the secret may have leaked.
- Log logins, failures and password changes with the user ID, but not emails or tokens.

## 8. Out of scope for now

Decided on 24 December 2026. Don't build these unless asked.

- **Email verification.** Anyone can sign up with an address they don't own, so an email address never proves who someone is. Don't use one to grant access, such as adding someone to a family by email.
- **Password reset.** A forgotten password means a lost account, so login has no "Forgot password?" link.

## 9. Done checklist

Test with two accounts, A and B:

- [ ] Logged out, every `/app` page and file address leads to `/login` or returns 401.
- [ ] B can't open, edit, share or delete A's private photo by using its ID, and sees the same result as for an ID that doesn't exist.
- [ ] B can view a photo shared with a family they are in, can't change it, and can't see the other families it is shared with.
- [ ] After B leaves the family, B can no longer open the photo or its file.
- [ ] After logout, a saved copy of the old cookie doesn't work.
- [ ] A session with a past `expiresAt` doesn't work.
- [ ] An ID sent as an object, such as `{ "$ne": null }`, is rejected.
- [ ] A wrong password and an unknown email give the same message in about the same time.
- [ ] `/login?callbackUrl=https://example.com` doesn't leave the site.
- [ ] `/api/auth/session` returns only the user ID and expiry time.
- [ ] After 5 failed logins, the right password is refused from that IP address but works from another.
- [ ] The same limit applies through `/api/auth/callback/credentials`.
- [ ] Signup rejects a 4-character password, even when the browser's check is bypassed.
- [ ] `npm run lint` and `npm run build` pass.

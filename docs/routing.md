# Routing

How URLs, folders and navigation work in this project. It uses the Next.js 16 App Router, where folders define routes. The photo, family and settings routes don't exist yet, except `/app/photos`, which is a placeholder. The rest is built.

[auth.md](auth.md) defines login and access checks, and [ui.md](ui.md) defines what each screen shows. This file covers where routes live and how they are named, protected and linked.

## 1. Rules

1. **Everything under `/app/*` requires login.** `proxy.ts` enforces this for every current and future route there.
2. **Anything private lives under `/app`**, including route handlers that serve photo files.
3. **The proxy is the first check, not the only one.** Pages, Server Actions and route handlers check the session again.
4. **Name routes after resources**, using plural nouns: `/app/photos`, not `/app/view-photos`.
5. **Use the file conventions** (`page`, `layout`, `error`, `not-found`, `route`) rather than custom routing code.
6. **Keep route files thin.** They read the URL, set up `<Suspense>` and arrange components. Data access lives in `lib/data/`.

## 2. Route map

| URL | File | Access | Purpose |
| --- | --- | --- | --- |
| `/` | `app/page.tsx` | Public | Redirects to `/app/photos` |
| `/login` | `app/(auth)/login/page.tsx` | Public | Log in |
| `/signup` | `app/(auth)/signup/page.tsx` | Public | Create an account |
| `/app` | `app/app/page.tsx` | Login | Redirects to `/app/photos` |
| `/app/photos` | `app/app/photos/page.tsx` | Login | The user's own photos |
| `/app/photos/[photoId]` | `app/app/photos/[photoId]/page.tsx` | Login | One photo |
| `/app/photos/[photoId]/file` | `app/app/photos/[photoId]/file/route.ts` | Login | The image file |
| `/app/families` | `app/app/families/page.tsx` | Login | The user's families |
| `/app/families/[familyId]` | `app/app/families/[familyId]/page.tsx` | Login | One family's shared photos |
| `/app/settings` | `app/app/settings/page.tsx` | Login | Profile and appearance |
| `/api/auth/*` | `app/api/auth/[...nextauth]/route.ts` | Public | NextAuth endpoints |
| `/api/health` | `app/api/health/route.ts` | Public | Database health check |

`/` needs no session check. It always redirects to `/app/photos`, and the proxy sends logged-out visitors on to `/login`.

Update this table whenever a route is added, renamed or removed.

## 3. Folder structure

```text
proxy.ts                        Protects /app/*
instrumentation.ts              Reports uncaught server errors
app/
├── layout.tsx                  Root layout: <html>, fonts, providers
├── page.tsx                    /
├── not-found.tsx               Any URL that matches no route
├── error.tsx                   Errors in public pages and the app shell
├── global-error.tsx            Errors in the root layout
├── (auth)/                     Group: not part of the URL
│   ├── layout.tsx              Shared login and signup layout
│   ├── actions.ts
│   ├── login/page.tsx          /login
│   └── signup/page.tsx         /signup
├── app/                        The /app URL segment
│   ├── layout.tsx              App shell: navbar for now, later a sidebar
│   ├── page.tsx                /app
│   ├── error.tsx
│   ├── not-found.tsx
│   ├── photos/
│   │   ├── page.tsx            /app/photos
│   │   ├── actions.ts
│   │   └── [photoId]/
│   │       ├── page.tsx        /app/photos/123
│   │       └── file/route.ts   /app/photos/123/file
│   ├── families/
│   │   ├── page.tsx            /app/families
│   │   ├── actions.ts
│   │   └── [familyId]/page.tsx /app/families/456
│   └── settings/page.tsx       /app/settings
└── api/
    ├── auth/[...nextauth]/route.ts
    └── health/route.ts
```

### Why `app/app/`

The first `app` is the router's root folder and never appears in the URL. The second creates the `/app` part. Both are needed.

| File | URL | Protected |
| --- | --- | --- |
| `app/app/photos/page.tsx` | `/app/photos` | Yes |
| `app/photos/page.tsx` | `/photos` | **No** |
| `app/(app)/photos/page.tsx` | `/photos` | **No**: groups don't add to the URL |

**Always check the URL a new private page gets, not just its folder.**

### Where other files go

| Code | Location |
| --- | --- |
| Components | `components/<feature>/`, such as `components/photos/` |
| Server Actions | `actions.ts` in the feature's route folder |
| Database access | `lib/data/` |

A folder without a `page` or `route` file has no URL, so `actions.ts` doesn't create one. The actions themselves can still be called by anyone, so each must check access.

## 4. Naming

| Part | Convention | Example |
| --- | --- | --- |
| Segment | Lowercase, `kebab-case` | `/app/shared-albums` |
| Collection | Plural noun | `/app/photos` |
| One item | Collection, then its ID | `/app/photos/[photoId]` |
| Dynamic segment | Resource name and `Id`, in `camelCase` | `[photoId]`, never `[id]` |
| Something belonging to an item | Nested under it | `/app/photos/[photoId]/file` |
| Single page for the user | Plain noun | `/app/settings` |
| Route group | Lowercase, in parentheses | `(auth)` |
| Query parameter | Lowercase, `kebab-case` | `?size=thumbnail` |

- **No verbs in URLs.** Creating, editing, sharing and deleting are Server Actions, opened from dialogs. There is no `/app/photos/delete`. If one ever needs its own page, use `/app/photos/new` or `/app/photos/[photoId]/edit`.
- **Nest only for ownership, and at most one level.** A photo can belong to several families, so its address is always `/app/photos/[photoId]`, never `/app/families/[familyId]/photos/[photoId]`.
- **Never put names, emails or captions in a URL.** URLs end up in browser history and server logs.
- **Avoid catch-all segments** (`[...slug]`). The only one is NextAuth's.
- **Use a group only to share a layout** without changing the URL. Two groups must not define the same URL.

## 5. Protecting `/app/*`

Next.js 16 renamed `middleware.ts` to `proxy.ts`. Only `proxy.ts` is used here; don't add a `middleware.ts`. There is one per project, in the repo root.

```ts
// proxy.ts
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = { matcher: "/app/:path*" };
```

- `:path*` means "zero or more segments", so this covers `/app` and everything below it. New routes need no extra setup.
- Visitors without a valid session cookie go to `/login?callbackUrl=…` and return to the page they wanted after logging in.
- The matcher must be a fixed string. Next.js reads it at build time and ignores variables.
- Keep the proxy fast. It checks the cookie but never queries the database.
- **Don't narrow the matcher or add exceptions.** A route that should be public belongs outside `/app`.

[auth.md](auth.md#4-protecting-app) has the full setup, including `auth.config.ts`.

### What each route must still do

The proxy can't tell that a session was revoked, or whether a photo belongs to the person asking. Next.js also warns that moving a Server Action to another route can silently remove its proxy protection.

| Route | Second check |
| --- | --- |
| Page | `requireViewerId()`, directly or through `lib/data/`, inside `<Suspense>` |
| Server Action | A `lib/data/` function that checks the session and ownership |
| Route handler | `getViewerId()`; return 401 when it is null |
| Layout | None. Layouts don't run again on every navigation, so they can't protect anything |

### Logged-in visitors to `/login` and `/signup`

These pages call `getViewerId()` inside `<Suspense>` and redirect to `/app/photos` if someone is logged in. Don't do this in the proxy: with a revoked session, the two would redirect to each other forever.

## 6. Pages and URL values

`params` and `searchParams` are promises. Type them with the global `PageProps` helper, using the route's URL without any group names.

```tsx
// app/app/photos/[photoId]/page.tsx
export default function PhotoPage({
  params,
}: PageProps<"/app/photos/[photoId]">) {
  return (
    <Suspense fallback={<PhotoSkeleton />}>
      {params.then(({ photoId }) => (
        <PhotoDetails photoId={photoId} />
      ))}
    </Suspense>
  );
}

async function PhotoDetails({ photoId }: { photoId: string }) {
  const photo = await getPhoto(photoId);
  if (!photo) notFound();
  // ...
}
```

- **Don't `await` URL values at the top of a page or layout.** They aren't known until a request arrives, so waiting there stops the static shell from appearing first.
- **Treat every URL value as untrusted.** `lib/data/` validates IDs and returns `null` for bad ones.
- **Don't use `generateStaticParams` under `/app`.** Private pages must not be built ahead of time.
- **Give private pages a general title**, such as "Photo | Family Photos". The page's static shell is public.

### Query parameters

Use them for how something is shown, never for which resource it is or who is asking. The page must still work without them, and must ignore values it doesn't recognize.

| Parameter | Used on | Purpose |
| --- | --- | --- |
| `callbackUrl` | `/login` | Where to go after login. Set by the proxy |
| `family` | `/app/photos/[photoId]` | The family page the user came from, so Previous and Next follow that list. Check membership as usual |
| `size` | `/app/photos/[photoId]/file` | Which size of the image to send, from a fixed list |

Open dialogs, unsaved text and anything private stay out of the URL.

## 7. Layouts, loading and errors

| File | Use |
| --- | --- |
| `layout.tsx` | Interface shared by several routes. It stays in place during navigation |
| `error.tsx` | Unexpected errors. Must be a Client Component |
| `not-found.tsx` | What `notFound()` shows |
| `loading.tsx` | Avoid; use `<Suspense>` inside the page instead |

- **Layouts:** put data such as the sidebar's family list inside its own `<Suspense>`. An `error.tsx` doesn't catch errors from the layout beside it.
- **Loading:** `loading.tsx` replaces the whole page. `<Suspense>` lets the title appear at once and only the data wait.
- **Errors:** show an `Alert` with a Try again button that calls the `retry` prop. Never show `error.message`. See [errors-and-validation.md](errors-and-validation.md#7-page-errors).
- **Not found:** call `notFound()` both when something doesn't exist and when the user may not see it. `app/app/not-found.tsx` then shows one message inside the app shell. A URL that matches no route at all shows `app/not-found.tsx`, even under `/app`.
- **Status codes:** a missing photo's page responds with 200, not 404, because the shell has already been sent. This is expected. Route handlers return real status codes.

Don't use parallel routes (`@folder`) or intercepting routes (`(.)folder`). [ui.md](ui.md#photo-page) calls for full pages rather than overlays with their own URLs.

## 8. Route handlers

Use a `route.ts` only for something that isn't a page, such as a file or a health check. Pages read data through `lib/data/` directly, and changes go through [Server Actions](data-mutations.md).

```ts
// app/app/photos/[photoId]/file/route.ts
export async function GET(
  _request: Request,
  { params }: RouteContext<"/app/photos/[photoId]/file">,
) {
  if (!(await getViewerId())) return new Response(null, { status: 401 });

  const { photoId } = await params;
  const file = await openPhotoFile(photoId); // Checks access, like getPhoto()
  if (!file) return new Response(null, { status: 404 });

  return new Response(file.stream, {
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, no-cache",
    },
  });
}
```

- **Private handlers go under `/app`, not `/api`**, because the proxy doesn't cover `/api`.
- **Keep them read-only**, as [auth.md](auth.md#4-protecting-app) requires.
- **A folder can't have both `page.tsx` and `route.ts`.** That is why the image has its own `file` segment.

## 9. Navigation

| Situation | Use |
| --- | --- |
| Link to a page | `<Link>` from `next/link` |
| Link to a route handler, such as a download | `<a>`. `<Link>` may run the handler early or more than once |
| Redirect while rendering or in a Server Action | `redirect()` from `next/navigation` |
| Navigate after a browser event | `useRouter()` from `next/navigation`, only when a link won't do |
| After logout | `window.location.replace("/login")`, to clear pages kept in memory |
| An old URL that has moved | `redirects` in `next.config.ts` |

- **`redirect()` and `notFound()` work by throwing.** Call them outside `try`/`catch`, or the error is swallowed. Where that isn't possible, use `unstable_rethrow` as in [errors-and-validation.md](errors-and-validation.md#unexpected-errors-in-actions).
- **A page that only redirects exports `instant = false`**, as `/` and `/app` do. Otherwise development mode reports that it has no instant UI to check.
- **After a change, call `refresh()`** from `next/cache` in the Server Action so the current page shows it. If the item was deleted, redirect to its list instead: `redirect("/app/photos")`.
- **Leave `prefetch` alone.** By default a link loads the page's shared shell in advance, which contains no private data here.
- **Pages are hidden, not removed, after navigation.** Close dialogs and clear passwords as described in [ui.md](ui.md#10-nextjs-behavior).
- **Mark the current page** in the sidebar with `usePathname()`. Match whole segments, so `/app/photos/123` highlights My photos.

## 10. Adding a route

1. Choose the URL using [section 4](#4-naming), and add it to the [route map](#2-route-map).
2. If it shows or changes anything private, create it under `app/app/`.
3. Add the `lib/data/` function first, with its session and ownership checks.
4. Add `page.tsx`, with data inside `<Suspense>` and a matching skeleton.
5. Call `notFound()` when the data function returns `null`.
6. Run `npx next typegen` if `PageProps` or `RouteContext` doesn't recognize the route.

Route files are code, so they need an approved plan first. See [ai-workflow.md](ai-workflow.md).

## 11. Done checklist

- [ ] The URL follows the naming rules and is in the route map.
- [ ] Logged out, opening a new `/app` page directly leads to `/login`, and logging in returns to it.
- [ ] A session deleted from the database no longer opens the page, even though its cookie is still valid.
- [ ] Another user's ID and an ID that doesn't exist give the same result.
- [ ] An invalid ID or query parameter doesn't cause an error page.
- [ ] The title and skeleton appear before the data.
- [ ] The browser's Back button and a page reload both work.
- [ ] `npm run lint` and `npm run build` pass.

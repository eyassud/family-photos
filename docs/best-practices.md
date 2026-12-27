# React and Next.js best practices

How to write fast React and Next.js code in this project. Read it before writing or reviewing components, data fetching, Server Actions or route handlers.

**Source:** every rule comes from Vercel's [React Best Practices](https://github.com/vercel-labs/agent-skills/blob/main/skills/react-best-practices/REFERENCE.md), version 1.0.0, read on 27 December 2026. All 70 rules are covered, in the source's priority order. Each keeps its source ID, such as `async-parallel`, so you can look up the full explanation.

**Adaptations:** text marked **Here:** is not from the source. It fits a rule to this project, based on our other docs or the Next.js docs in `node_modules/next/dist/docs/`. [Section 9](#9-where-this-project-differs-from-the-source) lists the places where we don't follow the source as written.

[auth.md](auth.md) and [ui.md](ui.md) win over this file. Never weaken an access check to make something faster.

| Priority | Section | Impact |
| --- | --- | --- |
| 1 | [Eliminating waterfalls](#1-eliminating-waterfalls) | Critical |
| 2 | [Bundle size](#2-bundle-size) | Critical |
| 3 | [Server-side performance](#3-server-side-performance) | High |
| 4 | [Client-side data fetching](#4-client-side-data-fetching) | Medium-high |
| 5 | [Re-renders](#5-re-renders) | Medium |
| 6 | [Rendering](#6-rendering) | Medium |
| 7 | [JavaScript](#7-javascript) | Low-medium |
| 8 | [Advanced patterns](#8-advanced-patterns) | Low |

Work from the top. Fixing one waterfall usually matters more than everything in sections 5 to 8.

Function names in the examples are illustrative; most don't exist yet.

## 1. Eliminating waterfalls

Each `await` that follows another adds a full round trip. This is the most common cause of slow pages.

### Run independent work in parallel (`async-parallel`)

```ts
// Avoid: two round trips, one after the other
const photos = await listPhotos();
const families = await listFamilies();

// Prefer: both at once
const [photos, families] = await Promise.all([listPhotos(), listFamilies()]);
```

**Here:** Server Actions called from the browser run one at a time, so `Promise.all` there doesn't help. Do the parallel work inside one action, or fetch in Server Components.

### Start dependent work as early as possible (`async-dependencies`)

When only some calls depend on each other, chain those and run the rest alongside.

```ts
const photoPromise = getPhoto(photoId);

const [photo, comments, families] = await Promise.all([
  photoPromise,
  photoPromise.then((photo) => (photo ? listComments(photo.id) : [])),
  listFamilies(),
]);
```

**Here:** use plain promises as above. The source also suggests the `better-all` package, which we don't have installed.

### Start early, await late in handlers and actions (`async-api-routes`)

In route handlers and Server Actions, start independent operations at once and await them when their results are needed.

**Here:** only public or static work may start before the session check. Private data waits for the viewer's ID, and changes wait for every check.

### Await only where the result is used (`async-defer-await`)

```ts
// Avoid: loads families even when there is no photo
const families = await listFamilies();
const photo = await getPhoto(photoId);
if (!photo) return null;

// Prefer
const photo = await getPhoto(photoId);
if (!photo) return null;
const families = await listFamilies();
```

This suits results that are often not needed. If both nearly always are, run them in parallel.

### Check cheap conditions first (`async-cheap-condition-before-await`)

If a condition needs both a local value and an awaited one, test the local value first.

```ts
if (files.length > 0 && (await hasStorageSpace())) {
  // ...
}
```

Keep the original order if the local check is expensive, depends on the awaited value, or side effects must happen in a fixed order.

**Here:** in `lib/data/`, the session check still comes first, as [auth.md](auth.md#5-users-and-their-own-data) requires.

### Stream slow parts with Suspense (`async-suspense-boundaries`)

Don't await data at the top of a page. Await it in the component that shows it, so everything else appears immediately.

```tsx
export default function PhotosPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">My photos</h1>
      <Suspense fallback={<PhotoGridSkeleton />}>
        <PhotoGrid />
      </Suspense>
    </>
  );
}

async function PhotoGrid() {
  const photos = await listPhotos();
  // ...
}
```

If two components need the same data, start the fetch once, pass the promise to both without awaiting it, and read it with `use()`.

The source advises against Suspense for data that decides the layout, important content above the fold for search engines, small fast queries, and places where a layout shift would be worse than waiting.

**Here:** those exceptions never apply to private data, which must always load inside `<Suspense>` because the static shell is public. Avoid layout shift with a `Skeleton` that matches the final layout.

## 2. Bundle size

Less JavaScript means pages become usable sooner.

### Avoid barrel files (`bundle-barrel-imports`)

A barrel file, such as an `index.ts` full of `export * from`, can load thousands of modules to use one.

- Import our own code from the file that defines it: `@/components/photos/photo-grid`, not `@/components`. Don't add barrel files.
- Import Lucide icons normally: `import { Upload } from "lucide-react"`. Next.js rewrites these to direct imports, and deep import paths lose their types.
- **Here:** `lucide-react` is optimized by default. For another large package, check the default list in `optimizePackageImports.md` before proposing a config change.

### Load heavy components on demand (`bundle-dynamic-imports`)

Use `next/dynamic` for large components that aren't needed at first.

```tsx
"use client";

const loadUploadDialog = () =>
  import("./upload-dialog").then((module) => module.UploadDialog);
const UploadDialog = dynamic(loadUploadDialog);
```

**Here:**

- Call `dynamic()` from a Client Component. Next.js doesn't split a Client Component's code when a Server Component imports it dynamically.
- `ssr: false` causes an error in Server Components. Use it only for something visible on load whose module reads `window` or `document` when imported.
- Import small components normally, since every split adds a request.

### Preload when someone shows intent (`bundle-preload`)

Start the download on hover or focus, before the click.

```tsx
<Button
  onMouseEnter={loadUploadDialog}
  onFocus={loadUploadDialog}
  onClick={() => startTransition(() => setOpen(true))}
>
  Upload
</Button>
```

**Here:** share one loader function between the preload and `dynamic()`, as above. The transition keeps the page on screen while the code loads.

### Other bundle rules

- **Load large modules only when a feature is used** (`bundle-conditional`). Call `import()` when the feature is turned on, and handle the import failing.
- **Load analytics and error tracking after hydration** (`bundle-defer-third-party`). **Here:** the source calls `dynamic(…, { ssr: false })` in the root layout, which fails in the App Router. Put that call in a small Client Component and render it from the layout.
- **Keep import and file paths readable by the build** (`bundle-analyzable-paths`). A path hidden in a variable makes the bundler include far too much.

```ts
// Avoid
const page = await import(pagePaths[name]);

// Prefer
const pages = {
  photos: () => import("./photos"),
  families: () => import("./families"),
};
const page = await pages[name]();
```

The same goes for `path.join(process.cwd(), someVariable)` in server code: write each full path out.

## 3. Server-side performance

### Check access inside every Server Action (`server-auth-actions`)

Server Actions are public endpoints. Anyone can call one directly without opening the page, so a check in the proxy, a layout or the page is not enough. Each action must check the session, validate its input and confirm the user may make the change.

```ts
"use server";

export async function updateCaptionAction(photoId: string, input: CaptionInput) {
  // updateCaption() checks the session, validates, and filters by owner.
  return runAction(() => updateCaption(photoId, input));
}
```

**Here:** the checks live in `lib/data/`, in this order: viewer, validation, then a query with the viewer's ID in its filter. The source's example takes a `userId` argument; ours never do. See [auth.md](auth.md#5-users-and-their-own-data) and [data-mutations.md](data-mutations.md).

### Never keep request data in module variables (`server-no-shared-module-state`)

One server process handles many people at once. A module-level variable is shared by all of them, so one person's data can appear in another's page.

```tsx
// Avoid: shared by every request
let currentViewer: string | null = null;

// Prefer: local to this render, passed down as props
async function PhotoGrid() {
  const viewerId = await requireViewerId();
  // ...
}
```

Module scope is fine for constants, static configuration, correctly keyed shared caches, and process-wide objects that hold no user data, such as the connection in `lib/db/connect.ts`.

### Fetch in sibling components (`server-parallel-fetching`)

A component rendered under an `await` can't start its own fetch until that `await` finishes. Give each piece of data its own component and render them side by side.

```tsx
// Avoid: FamilyMembers waits for getFamily()
async function FamilyContent({ familyId }: { familyId: string }) {
  const family = await getFamily(familyId);
  return (
    <>
      <h1>{family?.name}</h1>
      <FamilyMembers familyId={familyId} />
    </>
  );
}

// Prefer: both start together
function FamilyContent({ familyId }: { familyId: string }) {
  return (
    <>
      <FamilyName familyId={familyId} />
      <FamilyMembers familyId={familyId} />
    </>
  );
}
```

**Here:** this is safe only because every `lib/data/` function checks access itself. Never rely on a sibling having done so.

### Chain nested fetches per item (`server-parallel-nested-fetching`)

```ts
// Avoid: one slow photo delays every owner lookup
const photos = await Promise.all(ids.map((id) => getPhoto(id)));
const owners = await Promise.all(photos.map((photo) => getOwner(photo)));

// Prefer: each item moves on when it is ready
const owners = await Promise.all(
  ids.map((id) => getPhoto(id).then((photo) => getOwner(photo))),
);
```

**Here:** with MongoDB, one query using `$in` is usually better than a query per item. Use this pattern when the work can't be batched.

### Send the browser only what it uses (`server-serialization`)

Every prop passed from a Server to a Client Component is written into the page.

```tsx
// Avoid
<CaptionDialog photo={photo} />

// Prefer
<CaptionDialog photoId={photo.id} caption={photo.caption} />
```

**Here:** this is a privacy rule too. Anything passed to a Client Component can be read by the viewer, even if it never appears on screen.

### Don't send the same data twice (`server-dedup-props`)

React sends an object once if it is the same reference. `.filter()`, `.map()`, `.toSorted()` and spreading make new ones, so the data is sent again. Pass the original and derive the rest in the Client Component. Pass derived data instead when it is expensive to compute or the browser doesn't need the original.

**Here:** data the viewer may not see is always filtered out on the server.

### Deduplicate work within a request (`server-cache-react`)

Wrap database reads and session checks in React's `cache()`, so several components can ask for the same thing at the cost of one query.

```ts
export const getFamily = cache(async (familyId: string) => {
  const viewerId = await requireViewerId();
  // ...
});
```

- Pass strings and numbers. Arguments are compared by reference, so an inline object never matches.
- Identical `fetch` calls are already deduplicated during a render.
- **Here:** this works while rendering Server Components, not in route handlers. `getViewerId()` already uses it.

### Cache across requests with care (`server-cache-lru`)

`cache()` lasts for one request. For data reused between requests, the source suggests an in-memory `lru-cache`.

**Here:** use the `use cache` directive with `cacheLife` and `cacheTag` instead, which is built in. Two limits:

- **Never cache private data between requests**, with `use cache` or anything else. See [auth.md](auth.md#4-protecting-app). Nearly all our data is private, so this will rarely apply.
- By default the cache is in memory, so on serverless hosting it often doesn't last between requests.

### Load static files once (`server-hoist-static-io`)

Read fonts, logos and templates at module level, not on every request.

```ts
const logoPromise = readFile(join(process.cwd(), "public/logo.png"));

export async function GET() {
  const logo = await logoPromise;
  // ...
}
```

Don't do this for files that vary by user, change while the app runs, are very large, or are sensitive. **Here:** that rules out people's photos. Database connections also stay out of module scope, because builds run without a database.

### Do follow-up work after responding (`server-after-nonblocking`)

Use `after()` for logging, notifications and cleanup, so nobody waits for them.

```ts
const result = await updateCaption(photoId, caption);
if (result.ok) after(() => logEvent("caption-updated"));
return result;
```

`after()` runs even if the response fails or redirects.

**Here:**

- In Server Components, `cookies()` and `headers()` throw inside `after()`. Read them first and pass the values in. They work in Server Actions and route handlers.
- Don't defer anything the response depends on, such as counting login attempts or deleting a session.
- Never log emails, passwords or tokens.

## 4. Client-side data fetching

**Here:** load data in Server Components and change it with [Server Actions](data-mutations.md). Fetch from the browser only to read data, when a Server Component can't.

- **Don't fetch in `useEffect`** (`client-swr-dedup`). Each component instance sends its own request. The source recommends SWR, which shares requests and caches results. **Here:** SWR isn't installed. If a feature needs it, include it in the plan for approval.
- **Share global event listeners** (`client-event-listeners`). If many instances of a component listen for the same `window` event, register one listener that notifies them all. The source uses `useSWRSubscription()` for this.
- **Make scroll-related listeners passive** (`client-passive-event-listeners`). Pass `{ passive: true }` to `touchstart` and `wheel` listeners so scrolling doesn't wait for them, unless they call `preventDefault()`.
- **Version and minimize `localStorage`** (`client-localstorage-schema`). Put a version in the key, store only the fields you need, and wrap reads and writes in `try`/`catch`, because both can throw. **Here:** never store tokens, personal details or photo data.

```ts
const KEY = "upload-options:v1";

function saveOptions(options: { shareByDefault: boolean }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    // Storage is full, disabled or blocked.
  }
}
```

## 5. Re-renders

### State

**Derive values while rendering** (`rerender-derived-state-no-effect`). If a value can be computed from props or state, don't store it or sync it in an effect.

```tsx
// Avoid
const [remaining, setRemaining] = useState(2000);
useEffect(() => setRemaining(2000 - caption.length), [caption]);

// Prefer
const remaining = 2000 - caption.length;
```

**Use the function form when new state depends on old** (`rerender-functional-setstate`). It prevents stale values and keeps callbacks stable.

```tsx
setFiles((current) => current.filter((file) => file.id !== id));
```

**Pass a function for expensive initial state** (`rerender-lazy-state-init`). `useState(() => buildIndex(items))` runs once; `useState(buildIndex(items))` runs on every render. Simple values don't need it. **Here:** don't read `localStorage` this way in a component that renders on the server, where it doesn't exist.

**Keep fast-changing values in a ref** (`rerender-use-ref-transient-values`) when they don't affect what is rendered, such as a pointer position or timer ID.

### Subscriptions

- **Read values where they are used** (`rerender-defer-reads`). If only a click handler needs a search parameter, read `window.location.search` in the handler instead of calling `useSearchParams()`.
- **Subscribe to the answer, not the raw value** (`rerender-derived-state`). Use a media query that changes once, not a window width that changes on every pixel. **Here:** prefer Tailwind breakpoints, which need no JavaScript.

### Components and memoization

**Never define a component inside another** (`rerender-no-inline-components`). React sees a new component on every render and remounts it, which loses state and input focus. Define it at module level and pass props.

- **Move expensive work into a memoized child** (`rerender-memo`), so the parent can return early without doing it.
- **Hoist default objects, arrays and functions** (`rerender-memo-with-default-value`). A default such as `onClick = () => {}` is new on every render and defeats `memo()`. Use a module-level constant.
- **Don't memoize simple expressions** (`rerender-simple-expression-in-memo`). `useMemo` costs more than `a || b`.
- **Split unrelated work into separate hooks** (`rerender-split-combined-hooks`), so a change to one input doesn't redo everything.

**Here:** the React Compiler is not enabled, so manual memoization still counts. Use it for work that is actually expensive, not by default.

### Effects

**Put the result of an action in its event handler** (`rerender-move-effect-to-event`). Don't set `submitted` to true and respond in an effect, which can run twice or at the wrong time.

**Depend on simple values** (`rerender-dependencies`): `[photo.id]`, not `[photo]`. For a condition, compute the boolean first and depend on that.

### Keeping the interface responsive

- **Mark frequent, non-urgent updates as transitions** (`rerender-transitions`) with `startTransition`.
- **Defer expensive results while typing** (`rerender-use-deferred-value`). Without `useMemo`, the work still runs on every render.

```tsx
const deferredQuery = useDeferredValue(query);
const results = useMemo(
  () => filterPhotos(photos, deferredQuery),
  [photos, deferredQuery],
);
```

## 6. Rendering

### Loading and conditions

**Use `useTransition` for pending states** (`rendering-usetransition-loading`) rather than a hand-managed `isLoading`. It resets itself even if the work throws.

```tsx
const [isPending, startTransition] = useTransition();

<Button
  disabled={isPending}
  onClick={() =>
    startTransition(async () => {
      await leaveFamily(familyId);
    })
  }
>
  {isPending ? <Spinner data-icon="inline-start" /> : null}
  Leave family
</Button>;
```

**Use a ternary when the condition could be `0` or `NaN`** (`rendering-conditional-render`), because `&&` would show it on the page.

```tsx
{count > 0 ? <Badge>{count}</Badge> : null}
```

### Server and browser differences

- **Apply browser-only values before the first paint** (`rendering-hydration-no-flicker`). Reading a saved theme in an effect causes a flash; the source uses a small inline script. **Here:** `next-themes` does this for the theme, so don't write another script.
- **Silence only expected mismatches** (`rendering-hydration-suppress-warning`). Put `suppressHydrationWarning` on the one element that must differ, such as a local time. Never use it to hide a bug. **Here:** reading the current time or a random value while prerendering is also flagged by Next.js. Follow the fix it suggests.

### Showing and hiding

**Use `<Activity>` for expensive content that is toggled often** (`rendering-activity`), to keep its state and DOM.

**Here:** Next.js already does this for whole routes. Hidden pages keep their state, so close dialogs and clear passwords in a `useLayoutEffect` cleanup. See [ui.md](ui.md#10-nextjs-behavior).

### Resources

- **Never block the page with a script** (`rendering-script-defer-async`). Use `next/script` with a `strategy`, not a plain `<script src>`. **Here:** the default, `afterInteractive`, suits most scripts. Keep `beforeInteractive` for critical ones, in the root layout.
- **Hint at resources needed soon** (`rendering-resource-hints`) with `preconnect`, `prefetchDNS`, `preload` or `preinit` from `react-dom`. **Here:** `next/font` already preloads fonts and `next/link` prefetches routes, so this is mainly for other domains.

### Long lists and SVG

- **Skip rendering off-screen items** (`rendering-content-visibility`). The source uses `content-visibility: auto`. **Here:** that needs custom CSS, which [ui.md](ui.md#1-rules) forbids. "Load more" keeps lists short instead.
- **Hoist large static JSX** (`rendering-hoist-jsx`), especially big SVGs, to a module-level constant.
- **Animate a wrapper, not the SVG** (`rendering-animate-svg-wrapper`), so the browser can use the GPU. **Here:** use shadcn's `Spinner` as it is, and don't add animations.
- **Trim SVG precision** (`rendering-svg-precision`). One decimal place is usually enough.

## 7. JavaScript

These matter for large lists and code that runs very often. Elsewhere, choose whatever reads best.

| Rule | Do this |
| --- | --- |
| `js-tosorted-immutable` | Use `.toSorted()`, `.toReversed()`, `.toSpliced()` and `.with()`. `.sort()` changes the original, which breaks React state and props. **This one is about correctness, so always follow it.** |
| `js-length-check-first` | Compare array lengths before sorting or deeply comparing them |
| `js-batch-dom-css` | Don't alternate style changes with layout reads such as `offsetWidth`. Toggle a class instead |
| `js-request-idle-callback` | Run non-urgent browser work in `requestIdleCallback`, with a `setTimeout` fallback where it's unsupported. Not for anything the user is waiting for |
| `js-cache-function-results` | Cache repeated pure calls in a module-level `Map`. **Here:** on the server, never with user data |
| `js-set-map-lookups` | Use a `Set` for repeated membership checks |
| `js-index-maps` | Build a `Map` by ID instead of calling `.find()` in a loop |
| `js-early-exit` | Return as soon as the answer is known |
| `js-combine-iterations` | Replace several `.filter()` calls over one large array with a single loop |
| `js-flatmap-filter` | Use `.flatMap()` instead of `.map().filter(Boolean)` |
| `js-hoist-regexp` | Create regular expressions at module level, or in `useMemo` if they depend on props. Escape user input. A shared `/g` expression remembers its position between `.test()` calls |
| `js-cache-storage` | Keep `localStorage` and cookie reads in memory, and clear that copy when another tab may have changed them |
| `js-min-max-loop` | Find the smallest or largest item with a loop, not a sort |
| `js-cache-property-access` | Read deeply nested properties once, before a hot loop |

```ts
const nameById = new Map(members.map((member) => [member.id, member.name]));
const tiles = photos.map((photo) => ({
  ...photo,
  addedBy: nameById.get(photo.ownerId),
}));
```

**Here:** filter, sort and limit in the MongoDB query where possible, rather than loading everything and doing it in JavaScript.

## 8. Advanced patterns

**Call the latest callback without restarting an effect** (`advanced-event-handler-refs`, `advanced-use-latest`). Wrap it in `useEffectEvent`.

```tsx
function useWindowEvent(name: string, handler: (event: Event) => void) {
  const onEvent = useEffectEvent(handler);

  useEffect(() => {
    const listener = (event: Event) => onEvent(event);
    window.addEventListener(name, listener);
    return () => window.removeEventListener(name, listener);
  }, [name]);
}
```

**Leave Effect Events out of dependency arrays** (`advanced-effect-event-deps`). They change on every render, so listing one restarts the effect each time.

**Run app-wide setup once** (`advanced-init-once`). `useEffect(…, [])` runs again when a component remounts. Guard it with a module-level flag. **Here:** effects also run again when a hidden route is shown.

## 9. Where this project differs from the source

| Source | This project | Why |
| --- | --- | --- |
| `better-all` for dependent work | Plain promises | Avoids a package; the source gives this alternative |
| `lru-cache` between requests | `use cache`, public data only | Built in; private data must not be cached |
| SWR for browser data | Server Components first | SWR isn't installed, and most pages don't need it |
| Validate input, then check the session | Check the session first | Order set by [auth.md](auth.md) |
| Actions that accept a `userId` | User ID from the session only | Prevents acting as someone else |
| `dynamic(…, { ssr: false })` in a layout | Only in Client Components | An error in Server Components |
| Inline script for the theme | `next-themes` | Chosen in [ui.md](ui.md) |
| `content-visibility`, inline styles | Not used | No custom CSS or `style` props |

Adding any package, or turning on the React Compiler, needs approval under [ai-workflow.md](ai-workflow.md).

## 10. Done checklist

**Always**

- [ ] Independent work runs in parallel, and nothing is awaited before it is needed.
- [ ] Private data loads inside `<Suspense>`, with a skeleton that matches the final layout.
- [ ] Every Server Action and route handler that uses private data checks access through `lib/data/`.
- [ ] No request or user data is in module variables or a cache shared between requests.
- [ ] Client Components receive only the fields they use.

**When the change includes Client Components**

- [ ] `"use client"` is only on components that need it, and large ones that start hidden load on demand.
- [ ] No component is defined inside another.
- [ ] No effect derives state, fetches data or responds to a click.
- [ ] State and props are never changed in place.
- [ ] Dialogs, forms and passwords behave correctly after leaving the page and coming back.

**Before finishing**

- [ ] There are no hydration warnings in the browser console.
- [ ] `npm run lint` and `npm run build` pass.

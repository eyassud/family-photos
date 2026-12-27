# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Read the docs first

Before writing or changing any code, list the files in `docs/`, read every one relevant to the task, and follow them. If a request conflicts with a doc, or the doc leaves a needed decision open, ask before implementing.

- `docs/ai-workflow.md`: read before any code change. Propose a plan and wait for explicit approval before writing code.
- `docs/ui.md`: read before any work on pages, components, styling, forms or user-facing text.
- `docs/auth.md`: read before any work on login, sessions, routes under `/app`, Server Actions, route handlers or `lib/data/`.
- `docs/errors-and-validation.md`: read before any work on forms, input validation, Zod schemas, Server Action results, error messages, error pages or logging.
- `docs/data-mutations.md`: read before any work that creates, changes or deletes data, including Server Actions, forms and uploads.
- `docs/routing.md`: read before adding, renaming, linking or protecting routes, or changing `proxy.ts`.
- `docs/best-practices.md`: read before writing or reviewing components, data fetching, Server Actions or route handlers.
- `docs/testing.md`: read before writing or changing unit tests.

When adding a file to `docs/`, add it to this list.

## Commands

```bash
npm run dev      # dev server at http://localhost:3000
npm run build    # production build (also typechecks)
npm run lint     # ESLint over the whole repo; `npm run lint -- <path>` for one file

npm test                             # unit tests, once
npm test -- lib/app-path.test.ts     # one test file
npm run test:coverage                # unit tests with a coverage report in coverage/

npm run db:indexes  # create MongoDB collections and indexes; run once per environment and after index changes

# Typecheck only. typegen generates the global route types (e.g. LayoutProps<"/">) that tsc needs
npx next typegen && npx tsc --noEmit
```

Unit tests use Vitest and sit beside the code they test. The `unit-tester` agent writes them, only when the user asks for it by name.

## Current state

- Signup, login, logout and the protection of `/app/*` work, using NextAuth with sessions stored in MongoDB.
- `/app/photos` is a placeholder: it requires login but doesn't list photos. There is no photo storage, families or settings yet.
- Pages under `/app` share a top navbar with an account menu (name, email, Log out). It stands in for the sidebar shell planned in `docs/ui.md`.
- `/` and `/app` redirect to `/app/photos`. `/api/health` pings the database (200 if reachable, 503 if not).
- Mongoose models exist for families and photos, but nothing uses them yet.

## Architecture notes

Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4. The `@/*` import alias maps to the repo root (there is no `src/`).

**Caching model.** `next.config.ts` enables `cacheComponents` and `partialPrefetching`, which change how routes must be written:

- Data fetching is dynamic by default. Opt in to caching with the `use cache` directive plus `cacheLife` / `cacheTag`.
- Routes prerender to a static shell, and dynamic content streams into it.
- `export const runtime` is not supported; remove it if copied from an example.
- Navigating away hides a route with React `<Activity>` rather than unmounting it, so component state (form inputs, open dialogs) persists when the user returns.
- Links prefetch one shared App Shell per route. Content depending on `params` / `searchParams` loads after navigation unless the link sets `prefetch={true}`.

The relevant guides are `app/getting-started/caching.md`, `app/guides/migrating-to-cache-components.md`, and `app/guides/preserving-ui-state.md` under `node_modules/next/dist/docs/`.

**Database.** MongoDB through Mongoose. Copy `.env.example` to `.env.local` and set `MONGODB_URI`, `AUTH_SECRET` and `AUTH_URL`; they are only needed at runtime, not for builds. Always `await connectToDatabase()` from `lib/db/connect.ts` before using Mongoose: it shares one connection, and command buffering is off, so queries made before connecting throw. Queries that must be fresh per request go in a component inside `<Suspense>`; results shared between users can use `use cache`.

**Data isolation.** Data is private to its owner, except photos shared with families through `Photo.familyIds`.

- Every query on the models in `lib/db/models/` must filter by a scope field (for example `ownerId` or `familyIds` on photos) or `requireScope` throws. `findById` therefore fails on everything but users.
- That only proves a filter exists. Query models only from `lib/data/`, which must mark itself `server-only`, take the user ID from the session rather than user input, and return plain objects.
- Only a photo's owner may edit, delete or share it, and only with families they belong to. Show family members only the shared families they are in. When someone leaves a family, `$pull` it from their photos.
- Array rules (size limits, duplicates, owner membership) are not checked on `$push`, `$addToSet` or `$pull`; put them in the update's filter.
- `bulkWrite` updates skip validators.
- Local MongoDB is standalone, so transactions are unavailable.
- Models are reused across hot reloads; restart the dev server after changing a schema.

**Styling.** Tailwind runs through the `@tailwindcss/turbopack` loader rule in `next.config.ts`; there is no PostCSS or `tailwind.config` file. Theme tokens are defined in `app/globals.css` with `@theme inline`, backed by CSS variables that switch on the `.dark` class, which `next-themes` sets.

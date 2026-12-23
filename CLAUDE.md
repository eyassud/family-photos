# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev      # dev server at http://localhost:3000
npm run build    # production build (also typechecks)
npm run lint     # ESLint over the whole repo; `npm run lint -- <path>` for one file

# Typecheck only. typegen generates the global route types (e.g. LayoutProps<"/">) that tsc needs
npx next typegen && npx tsc --noEmit
```

No test runner is configured.

## Current state

The project is still the unmodified `create-next-app` scaffold: a single `/` route in `app/`, with no data layer, auth, storage, or API routes. Page content and the metadata in `app/layout.tsx` are template placeholders.

## Architecture notes

Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4. The `@/*` import alias maps to the repo root (there is no `src/`).

**Caching model.** `next.config.ts` enables `cacheComponents` and `partialPrefetching`, which change how routes must be written:

- Data fetching is dynamic by default. Opt in to caching with the `use cache` directive plus `cacheLife` / `cacheTag`.
- Routes prerender to a static shell, and dynamic content streams into it.
- `export const runtime` is not supported; remove it if copied from an example.
- Navigating away hides a route with React `<Activity>` rather than unmounting it, so component state (form inputs, open dialogs) persists when the user returns.
- Links prefetch one shared App Shell per route. Content depending on `params` / `searchParams` loads after navigation unless the link sets `prefetch={true}`.

The relevant guides are `app/getting-started/caching.md`, `app/guides/migrating-to-cache-components.md`, and `app/guides/preserving-ui-state.md` under `node_modules/next/dist/docs/`.

**Styling.** Tailwind runs through the `@tailwindcss/turbopack` loader rule in `next.config.ts`; there is no PostCSS or `tailwind.config` file. Theme tokens are defined in `app/globals.css` with `@theme inline`, backed by CSS variables that switch on `prefers-color-scheme`.

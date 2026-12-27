# UI specification

How the Family Photos interface looks, behaves and is built. It covers every planned screen. Login and signup are built. `/app/photos` is a placeholder with a top navbar instead of the sidebar app shell; everything else is still to be built.

**Goals:** photos come first, the interface stays quiet, every task works on a phone, and it is always clear who can see a photo.

## 1. Rules

1. **Every UI element is a shadcn component** from `components/ui/`. If shadcn doesn't have it, change the design rather than building one.
2. **No custom CSS.** `app/globals.css` contains only what the shadcn CLI generates. No CSS modules, `style` props, `@apply`, keyframes or extra tokens.
3. **Don't edit `components/ui/`.** Use the components' own `variant` and `size` props.
4. **Tailwind classes are for layout and text only**, as in shadcn's own examples:

| Allowed | Not allowed |
| --- | --- |
| Flex, grid, gap, padding, margin, width, max height, overflow, breakpoints | Arbitrary values such as `w-[437px]` |
| `object-cover`, `object-contain`, `truncate`, `sr-only` | Palette colors such as `bg-emerald-800` |
| The text styles in [section 3](#3-visual-design) | Custom shadows, borders, radii, gradients or animations |
| `text-muted-foreground` | Overriding a component's colors or height |

App components such as `PhotoGrid` are fine when they only arrange shadcn components and hold data or state. Plain semantic HTML (`main`, `h1`, `ul`, `form`), `next/link`, `next/image` and Lucide icons are also fine.

## 2. Setup

Use the `base-nova` style: Base UI primitives, neutral colors, Lucide icons and Geist.

```bash
npx shadcn@latest init -d

npx shadcn@latest add alert alert-dialog aspect-ratio avatar badge breadcrumb \
  button card checkbox dialog dropdown-menu empty field input input-group item \
  label progress select separator sidebar skeleton spinner textarea toast tooltip

npm install next-themes
```

The two shadcn commands were tried on a copy of this repo. They work with the Turbopack Tailwind loader, without PostCSS, and the production build passes. Three follow-ups are needed:

- **Font:** the generated theme reads `--font-sans`, but `app/layout.tsx` defines `--font-geist-sans`. Rename the variable in the `Geist()` call to `--font-sans`, or Geist won't load.
- **Lint:** the generated `hooks/use-mobile.ts` fails `react-hooks/set-state-in-effect`. Turn that rule off for this one file in `eslint.config.mjs`.
- **Dark mode:** shadcn uses a `.dark` class instead of `prefers-color-scheme`. Wrap the app in the `next-themes` provider with `attribute="class"`, `defaultTheme="system"`, `enableSystem` and `disableTransitionOnChange`, and add `suppressHydrationWarning` to `<html>`.

The root layout also needs `TooltipProvider` and one `Toaster`.

**Base UI conventions**

- Compose with `render={<Link href="…" />}`, not `asChild`.
- Style a link as a button with `<Link className={buttonVariants()}>`, not `Button` with `render`.
- Put `data-icon="inline-start"` or `"inline-end"` on icons inside buttons.
- Toasts come from `@/components/ui/toast` through `toast.add()`, not Sonner.

## 3. Visual design

Neutral surfaces let the photos supply the color. Use the generated light and dark themes unchanged.

| Text | Element and classes |
| --- | --- |
| Page title | `h1`, `text-2xl font-semibold tracking-tight` |
| Section title | `h2`, `text-lg font-semibold` |
| Body | `text-sm` |
| Supporting text | `text-sm text-muted-foreground` |

- **Spacing:** `gap-2` within a group, `gap-4` between related items, `gap-6` between sections. Page padding is `p-4 md:p-6`.
- **Width:** photo grids fill the space. Forms and settings use `max-w-2xl`; auth cards use `max-w-sm`.
- **Buttons:** one `default` button per view. Use `outline` for secondary actions and `ghost` for toolbar icons.
- **Motion:** only what the components include.

## 4. Responsive behavior

Write mobile styles first, then add breakpoints. Support widths from 320px up, and 200% zoom, without horizontal scrolling.

| Width | Navigation | Photo grid | Photo page |
| --- | --- | --- | --- |
| Below 640px | Sidebar opens as a sheet | 2 columns | Details below photo |
| 640px (`sm`) | Same | 3 columns | Same |
| 768px (`md`) | Sidebar always visible, collapsible | 3 columns | Same |
| 1024px (`lg`) | Same | 4 columns | Details beside photo |
| 1280px (`xl`) | Same | 5 columns | Same |

- **Touch:** use `size="lg"` (36px) for main actions and `size="icon-lg"` for icon buttons, with at least `gap-2` between them. Never use the `xs` sizes for actions.
- **No hover-only features.** Anything in a tooltip must also be available another way.
- **Long dialogs:** `DialogContent` doesn't scroll by default. Add `max-h-dvh overflow-y-auto`.
- **Full height:** use `min-h-svh`, not `min-h-screen`, so mobile browser bars don't cover content.
- **Long text:** truncate names in lists and show them in full on the detail page.

## 5. App shell

**For now,** signed-in pages use a top navbar, `components/app-navbar.tsx`, with the app name and an account menu (`components/auth/user-menu.tsx`) containing Log out. The sidebar below is still the plan once there are more pages to link to. Move `UserMenu` into `SidebarFooter` then.

Signed-in pages share one layout built from `SidebarProvider`, `Sidebar` (`collapsible="icon"`) and `SidebarInset`.

```text
┌──────────────┬─────────────────────────────────────────┐
│ Family Photos│ [≡] Breadcrumb                 [Upload] │
│              ├─────────────────────────────────────────┤
│ My photos    │ Page title                              │
│ Families     │ Supporting text                         │
│  · Eastwoods │                                         │
│  · Cousins   │ Page content                            │
│              │                                         │
│ [Account  ⌄] │                                         │
└──────────────┴─────────────────────────────────────────┘
```

- **Header:** `SidebarTrigger`, `Breadcrumb` and an Upload button. On mobile, show only the current page in the breadcrumb.
- **Sidebar:** `SidebarMenuButton` links. Mark the current page with `isActive` and `aria-current="page"`.
- **Account menu:** `DropdownMenu` in `SidebarFooter` with Settings and Log out.
- **Mobile:** the sheet doesn't close itself after a link is tapped. Call `setOpenMobile(false)`.
- **Landmarks:** `SidebarInset` already renders `<main>`, so pages must not add another. Wrap the sidebar links in a labelled `<nav>`.
- **Skip link:** the first focusable element is a "Skip to content" link using `buttonVariants()` with `sr-only focus:not-sr-only`.

## 6. Screens

| Route | Purpose |
| --- | --- |
| `/` | Redirects to `/app/photos`, or `/login` when signed out |
| `/login`, `/signup` | Account access |
| `/app/photos` | The user's own photos |
| `/app/photos/[photoId]` | One photo and its details |
| `/app/families` | Families the user belongs to |
| `/app/families/[familyId]` | Photos shared with a family, and its members |
| `/app/settings` | Profile and appearance |

Everything under `/app` requires login. See [auth.md](auth.md).

### Login and signup

A centered `Card` on a plain background, with the app name above it.

- **Fields:** `FieldGroup` with a `Field`, `FieldLabel` and `Input` for each. Signup adds Name and a `FieldDescription`: "Use at least 5 characters."
- **Password:** `InputGroup` with an `InputGroupButton` labelled "Show password" or "Hide password".
- **Submit:** full-width `Button size="lg"`. While sending, disable it and show a `Spinner` next to the label.
- **Failed login:** a destructive `Alert` above the form: "Email or password is incorrect." Never say which one was wrong.
- **Footer:** a link to the other form. There is no password reset, so don't add a "Forgot password?" link.

Keep three behaviors: `method="post"`, clearing the form when the route is hidden, and masking the password again when the route is hidden.

### My photos

- **Header:** title, photo count and Upload.
- **Grid:** a `ul` of square tiles, newest first. Each tile is a `Link` around an `AspectRatio` with the image cropped by `object-cover`.
- **Sharing status:** below each tile, a `Badge` reads "Private" or "2 families". Don't place text over photos.
- **More photos:** a "Load more" button instead of infinite scroll. Announce the number added, and move focus to the first new photo.
- **Empty:** `Empty` with "No photos yet", "Upload your first photo. Only you can see it until you share it.", and Upload.

### Upload

A `Dialog` opened from the header.

1. **Choose:** a labelled `Input type="file"` with `multiple` and `accept` set from `PHOTO_MIME_TYPES`. A `FieldDescription` lists the formats and says "Up to 1 MB per photo."
2. **Share:** optional family checkboxes, all unchecked, with "Only you can see photos you don't share."
3. **Progress:** an `ItemGroup` with one `Item` per file, showing its name, size and status, with a `Spinner` on the one being sent. One `Progress` above the list counts finished photos: "3 of 8 uploaded".

Check type and size before uploading. Reject photos over 1 MB; don't shrink them automatically. If one file fails, continue with the rest, explain the problem in an `Alert` in the dialog, and offer Retry on that file, unless its type or size was the problem. Finish with a toast: "8 photos uploaded".

### Photo page

A full page rather than a lightbox, so links, the back button and small screens all work.

- **Photo:** uncropped, using `object-contain`, with its stored `width` and `height` set to prevent layout shift.
- **Previous and Next:** labelled buttons that follow the order of the list the user came from.
- **Details:** caption, date taken, who added it, and the families it is shared with.

| Viewer | Sees | Can do |
| --- | --- | --- |
| Owner | Every family it is shared with | Edit caption, share, delete |
| Family member | Only shared families they are also in | View |

Leave out actions people can't use; don't show them disabled. The server must enforce the same rules.

- **Edit caption:** `Dialog` with a `Textarea` and a 2,000-character limit.
- **Share:** `Dialog` with a `Checkbox` per family, up to 20. Show the result before saving: "Members of Eastwoods will be able to see this photo."
- **Delete:** `AlertDialog` titled "Delete this photo?" with "It will be removed for you and every family it's shared with. This can't be undone." Buttons: Cancel and Delete photo.

### Families

- **List:** a responsive grid of `Card`s with the family name, member count and an "Owner" `Badge` where it applies.
- **Create:** `Dialog` with one Name field, up to 100 characters.
- **Empty:** `Empty` with "No families yet", a short explanation and Create family.

### Family page

- **Photos:** the same grid as My photos, but each tile names who added the photo instead of its sharing status.
- **Members:** a button opens a `Dialog` with an `ItemGroup`. Each `Item` has an `Avatar` with initials, a name and an "Owner" `Badge` where it applies. The limit is 50 members.
- **Owner actions:** rename the family and remove a member.
- **Member action:** leave the family. The owner can't leave.
- **Confirm removing or leaving** with an `AlertDialog` that says the person's own photos will stop being shared with this family.

### Settings

Two `Card`s:

- **Profile:** name and email in a `Field` form with a Save button.
- **Appearance:** a `Select` with System, Light and Dark. Render it only after mounting, because the server doesn't know the saved theme.

## 7. States and feedback

| Situation | Component | Behavior |
| --- | --- | --- |
| Page loading | `Skeleton` | Matches the final layout, inside `<Suspense>` |
| Action running | `Spinner` in the button | Disable the button and keep its label |
| Upload running | `Progress` | Show how many photos have finished |
| Nothing to show | `Empty` | Say why, and offer the next step |
| Field error | `Alert` above the form | List every problem and mark each invalid field. Don't use `FieldError` |
| Form or page error | `Alert` | Say what happened, and offer Try again |
| Success | Toast | Short; never the only place important information appears |
| Not found or no access | `Empty` | Same message for both, so private photos aren't revealed |

Don't lose what someone typed when a request fails. See [errors-and-validation.md](errors-and-validation.md) for how errors are written, returned and shown.

## 8. Forms

- Every input has a visible `FieldLabel`. A placeholder is not a label.
- Validate on submit, then recheck a field as it is corrected. Always validate on the server too.
- For an invalid field, set `data-invalid` on `Field` and `aria-invalid` on the input. Link the field's message in the `Alert` with `aria-describedby`, and focus the first invalid field.
- Use the right `type` and `autoComplete`, and allow pasting into password fields.
- Mark optional fields "(optional)".

## 9. Accessibility

The target is WCAG 2.2 AA. The components handle most keyboard and focus behavior. These parts are up to us:

- **Headings:** `CardTitle`, `EmptyTitle` and `ItemTitle` render a `div`. Put a real heading inside when the text is a heading. Each page has one `h1`.
- **Lists:** `ItemGroup` has `role="list"`, but `Item` has no matching role. Add `role="listitem"`, or the list is announced incorrectly.
- **Icon buttons:** give each an `aria-label`. Hide decorative icons with `aria-hidden="true"`.
- **Photos:** use the caption as alt text. Without one, use "Photo added by Sam on 12 March 2026". Never use the file name.
- **Dialogs:** always include a title and description. Focus returns to the button that opened it; after a deletion, move focus to the page title.
- **Announcements:** use one polite live region for upload and "Load more" results.
- **Color:** never the only signal. Pair it with text or an icon.
- **Reduced motion:** the generated components have few reduced-motion rules, so test with the setting on and don't add motion.

### Contrast in the default theme

Calculated from the generated color values. Text needs 4.5:1; control edges and focus indicators need 3:1.

| Pair | Light | Dark | What to do |
| --- | --- | --- | --- |
| Muted text on background | 4.73 | 7.63 | Fine |
| Muted text on muted surface | **4.34** | 5.83 | Use normal text color on muted surfaces |
| Error text on background | 4.76 | Not checked | Fine in light mode |
| Destructive button text | **3.99** | 4.63 | Don't use the `destructive` button or menu item |
| Focus ring color on background | **2.59** | 4.18 | See decision 1 |
| Input border on background | **1.26** | **1.47** | See decision 1 |

Destructive actions therefore use the `default` button with a specific label, such as "Delete photo", inside an `AlertDialog`.

## 10. Next.js behavior

- **Routes are hidden, not unmounted.** Close dialogs and menus in a `useLayoutEffect` cleanup, and reset forms after they succeed. Keep unfinished drafts, except passwords.
- **Private data** loads inside `<Suspense>` with a `Skeleton` fallback, so the shell appears at once.
- **Sidebar state:** always start open. The component saves its state in a cookie, but reading that cookie would make the shell dynamic.
- **Private images:** set `unoptimized` on `next/image` when the image URL requires a login, as the Next.js docs advise. The server must then provide suitable sizes, because grid tiles must not download originals.
- **Loading priority:** use `loading="eager"` for the main photo and leave the rest lazy. `priority` is deprecated.
- **Client components:** keep them small. Pages and grids stay on the server; dialogs, forms and menus run on the client.

## 11. Writing

- Use plain words and sentence case: "Upload photos", not "Upload Assets".
- Name buttons after what they do: "Delete photo", not "OK".
- Use the same word in the button, dialog and toast.
- Say what went wrong and what to do next. Don't blame the user.

## 12. Decisions needed

1. **Focus ring and input border contrast.** The default theme misses the 3:1 target. The fix is to change the `--ring` and `--input` values in the generated theme, but that goes against the "no custom CSS" rule. Until this is decided, the app can't claim full WCAG 2.2 AA.
2. **Adding family members.** There is no invitation model, so the Members dialog has no Add action yet.
3. **HEIC and HEIF photos.** Uploads allow them, but most browsers can't display them. The server needs to create a JPEG or WebP copy.

## 13. Done checklist

A screen is ready when:

- [ ] It uses only shadcn components and allowed classes, with no changes to `components/ui/`.
- [ ] It works at 320, 768, 1024 and 1440px, in light and dark mode, and at 200% zoom.
- [ ] Every task can be done with a keyboard, with visible focus.
- [ ] It has been checked with VoiceOver, and an automated tool such as axe reports no new issues.
- [ ] Loading, empty, error and long-text states have been checked.
- [ ] It has been tried on a real phone.
- [ ] `npm run lint` and `npm run build` pass.

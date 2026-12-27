# Data mutations

How the app creates, changes and deletes data. Read it before writing anything that saves.

[errors-and-validation.md](errors-and-validation.md) covers schemas, results and messages. [auth.md](auth.md#5-users-and-their-own-data) covers who may change what.

**Current state:** only signup, login and logout change data so far. The examples about families and photos are a plan.

## 1. Rules

1. **Change data only through Server Actions.** Don't add API routes, or call `fetch` with `POST`, `PUT`, `PATCH` or `DELETE`.
2. **Actions take typed values, never `FormData`.** The types come from Zod schemas.
3. **Types are not a check.** Anyone can send an action any value, so `lib/data/` parses the input with Zod again.
4. **The browser asks; the server decides.** Client code collects input, calls one action and shows the result.
5. **Never accept a user ID, owner or role as input.** Take the user from the session.
6. **Every write filters by the viewer**, in the write itself.
7. **Return an `ActionResult`**, not the saved document.

The one API route that can change data is NextAuth's own, `/api/auth/*`. Our forms don't call it, and it isn't a pattern to follow. Scripts such as `npm run db:indexes` are outside these rules.

## 2. How a change works

| Step | Where | What it does |
| --- | --- | --- |
| 1. Collect | Client Component | Reads the input, checks it with the schema, shows problems |
| 2. Call | `actions.ts` in the route folder | Typed entry point. Calls one `lib/data/` function, then updates the page |
| 3. Decide and save | `lib/data/` | Checks the session, parses the input, writes with the viewer in the filter |
| 4. Last defense | Mongoose model | Limits, unique indexes, `requireScope`, `safeUpdates` |

Actions stay thin. If one contains a query or a permission check, move it to `lib/data/`.

## 3. Typed input

Define the schema once and get the type from it.

```ts
// lib/validation/photos.ts
import { z } from "zod";

export const captionInput = z.object({
  caption: z
    .string({ error: "Enter a caption." })
    .trim()
    .max(2000, { error: "Use 2,000 characters or fewer for the caption." }),
});

export type CaptionInput = z.infer<typeof captionInput>;
```

```ts
// app/app/photos/actions.ts
"use server";

import { refresh } from "next/cache";
import { runAction } from "@/lib/actions/run-action";
import { updateCaption } from "@/lib/data/photos";
import type { CaptionInput } from "@/lib/validation/photos";
import type { ActionResult } from "@/lib/validation/result";

export async function updateCaptionAction(
  photoId: string,
  input: CaptionInput,
): Promise<ActionResult> {
  return runAction(async () => {
    const result = await updateCaption(photoId, input);
    if (result.ok) refresh();
    return result;
  });
}
```

```ts
// lib/data/photos.ts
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

- **The action is typed; the data function takes `unknown`.** The action's types catch our own mistakes while coding. `unknown` makes TypeScript insist that the data is parsed before use.
- **Pass the ID of the thing being changed first, then one input object.** A bad ID means "no longer available", not a form problem.
- **Send only what the person can change.** Never send a whole photo or family back to the server.
- **Save named fields from `parsed.data`.** Never spread input into `$set` or `create`.
- **A schema must accept its own output**, because the browser sends the parsed result and the server parses it again. Trimming and lowercasing are safe.
- **Use values an action can receive:** strings, numbers, booleans, `null`, dates, arrays, plain objects and `File`. Class instances, Mongoose documents and ordinary functions don't work.
- **Export only actions from a `"use server"` file.** Every exported function in it can become a public endpoint, so helpers go elsewhere.

## 4. Calling an action

Forms use `useValidatedForm`. For everything else, call the action in a transition:

```tsx
"use client";

export function DeletePhotoButton({ photoId }: { photoId: string }) {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setProblems([]);
    startTransition(async () => {
      const result = await submit(() => deletePhotoAction(photoId));
      if (!result.ok) setProblems(result.problems);
    });
  }

  return (
    <>
      <FormAlert id="delete-photo" problems={problems} />
      <Button disabled={isPending} onClick={handleClick}>
        {isPending ? <Spinner data-icon="inline-start" /> : null}
        Delete photo
      </Button>
    </>
  );
}
```

### Forms

`useValidatedForm` reads the fields, parses them with the schema, and passes the typed result to the action. Its signature:

```ts
function useValidatedForm<Input>(options: {
  schema: ZodType<Input>;
  action: (input: Input) => Promise<ActionResult>;
}): { /* id, formRef, problems, isPending, isInvalid, onSubmit, onChange */ };
```

- **`FormData` stays inside that hook**, only as the browser's way to read the fields. It is parsed at once and never reaches an action.
- **Don't use `<form action={…}>` or `useActionState` with a form.** Both hand the action `FormData`, and React clears the form even when saving fails.
- **For checkboxes, selects and pickers, keep the value in state** and build the object yourself, such as `{ familyIds: selectedIds }`. Reading fields by name keeps only the last checkbox.

### What client code may do

| Fine in the browser | Belongs on the server |
| --- | --- |
| Check input to give fast feedback | The check that counts |
| Show a spinner, a problem or a toast | Deciding whether something is allowed |
| Keep unsaved input in state | Working out values to save, such as owner, counts or dates |
| Close a dialog after success | Updating lists after a change |

- **Don't update the screen before the server answers.** No `useOptimistic`, and no editing a local copy of server data. The action returns the updated page.
- **Actions run one at a time in each browser tab.** For several changes at once, write one action that does them all.
- **Changing data while a page loads is not allowed.** Changes follow something the person did.

## 5. Updating the page

| After | In the action |
| --- | --- |
| Create or edit | `refresh()` from `next/cache` |
| Delete, from the item's own page | `redirect("/app/photos")` |
| Changing data cached with `use cache` | `updateTag()` with the data's tag |
| Logout | Nothing. The browser loads `/login` ([auth.md](auth.md)) |

- **Private data is never cached**, so `refresh()` is normally enough. `updateTag()` is only for public data.
- **Refresh only when it worked.**
- **`redirect()` works by throwing.** Nothing after it runs. `runAction` lets it through.
- **Don't also call `router.refresh()`.** The action's response already contains the new page.

## 6. Writing safely

Local MongoDB has no transactions, so each write must be safe on its own.

- **Prefer one write to one document.** It fully happens or doesn't.
- **Put conditions in the filter.** Reading first and writing later lets two requests both pass the check.
- **Let unique indexes catch duplicates**, then turn error `11000` into a problem.
- **Use `matchedCount`, not `modifiedCount`.** Saving an unchanged caption matches 1 and modifies 0, and it isn't an error.
- **`$push`, `$addToSet` and `$pull` skip array rules.** Put limits, duplicates and the owner's membership in the filter.
- **Never use `bulkWrite` for input**, because it skips validators.

### When a change needs several writes

Order them so that stopping halfway never exposes a private photo.

| Change | Order | If it stops halfway |
| --- | --- | --- |
| Upload a photo | Store the file, then create the record. If that fails, delete the file | An unused file nobody can open |
| Delete a photo | Delete the record, then the file | An unused file nobody can open |
| Leave a family, or remove a member | `$pull` the family from their photos, remove the member, then `$pull` again | Their photos are private and they are still a member, so trying again works |

Make each step safe to repeat. The second `$pull` when leaving catches a photo shared in between. If only that one fails, log it, because the person can no longer try again themselves.

### Sharing a photo

The Share dialog sends every selected family, and the server replaces the whole list:

```ts
export async function sharePhoto(
  photoId: unknown,
  input: unknown,
): Promise<ActionResult> {
  const viewerId = await requireViewerId();
  const id = objectId.safeParse(photoId);
  if (!id.success) return failed("This photo is no longer available.");
  const parsed = shareInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const familyIds = [...new Set(parsed.data.familyIds)];

  await connectToDatabase();
  const allowed = await FamilyModel.countDocuments({
    _id: { $in: familyIds },
    "members.userId": viewerId,
  });
  if (allowed !== familyIds.length) {
    return failed("You're no longer in one of these families. Reload the page.");
  }

  const result = await PhotoModel.updateOne(
    { _id: id.data, ownerId: viewerId },
    { $set: { familyIds } },
  );
  return result.matchedCount === 1
    ? { ok: true }
    : failed("This photo is no longer available.");
}
```

`shareInput` is `z.object({ familyIds: z.array(objectId).max(MAX_FAMILIES_PER_PHOTO) })`, with a message for each rule. The person could leave a family between the check and the write, so check membership again afterwards and `$pull` any family they have left.

## 7. Uploading photos

Photos also go through a Server Action, as a typed `File`:

```ts
// lib/validation/photos.ts
export const photoUpload = z.object({
  file: z
    .file({ error: "Choose a photo." })
    .max(MAX_PHOTO_BYTES, { error: "Choose a photo of 1 MB or less." })
    .mime([...PHOTO_MIME_TYPES], { error: "Choose a supported photo format." }),
  familyIds: z
    .array(objectId, { error: "Choose families from the list." })
    .max(MAX_FAMILIES_PER_PHOTO, { error: "Choose 20 families or fewer." }),
});

export type PhotoUpload = z.infer<typeof photoUpload>;
```

```ts
// app/app/photos/actions.ts
export async function uploadPhotoAction(
  input: PhotoUpload,
): Promise<ActionResult> {
  return runAction(async () => {
    const result = await uploadPhoto(input);
    if (result.ok) refresh();
    return result;
  });
}
```

- **Send one photo per call**, in a loop. One failure then doesn't affect the others, and each request stays small.
- **Set `experimental.serverActions.bodySizeLimit` to `"1.1mb"`.** The default 1 MB counts the whole request, so a photo just under our limit would be refused before our check runs.
- **Show progress as photos finished**, such as "3 of 8 uploaded". Server Actions can't report how much of one file has been sent.
- **Read the image itself on the server** to confirm its type and get its width and height. The browser's claims can be false.
- **Create `storageKey` on the server.** Never build it from the file name.

## 8. Security and production

- **Next.js rejects actions called from other sites** by comparing the `Origin` and `Host` headers. Behind a host that changes them, set `experimental.serverActions.allowedOrigins`; never work around the check.
- **Hiding a button protects nothing.** The action can still be called.
- **Limit how often costly or guessable actions can run**, as login and signup do ([auth.md](auth.md#limiting-attempts)).
- **With more than one server, set the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` on all of them.** Otherwise, one server can't read action references made by another.
- **A page left open during a deployment may call an action that no longer exists.** `submit` shows a message that suggests reloading.
- **A lost connection doesn't mean nothing was saved.** The change may have worked before the reply was lost. Edits and deletes are safe to repeat, but a repeated create can make a duplicate.
- **Keep `logging.serverFunctions` set to `false`** in `next.config.ts`. Otherwise `npm run dev` prints every action's arguments, including passwords.
- **Don't log input.** Record what happened and the user's ID, as `logEvent` does.

## 9. Done checklist

- [ ] The change goes through one Server Action, with no new route handler or `fetch`.
- [ ] The action's parameters are typed from a Zod schema, with no `FormData`, `any` or casts.
- [ ] The `lib/data/` function checks the session, then parses, then writes with the viewer in the filter.
- [ ] Called directly with a wrong type, an object as an ID, extra fields or someone else's ID, it changes nothing.
- [ ] Logged out, it goes to `/login` and changes nothing.
- [ ] A double click makes one change.
- [ ] After success the page shows the change without a reload. After failure the input is still there.
- [ ] For several writes, stopping after each step leaves nothing exposed.
- [ ] `npm run lint` and `npm run build` pass.

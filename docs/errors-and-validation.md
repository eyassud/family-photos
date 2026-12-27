# Errors and validation

How the app checks input, and what people see when something goes wrong. The shared parts are built and used by login and signup. Examples about families and photos are still a plan.

[auth.md](auth.md) covers access checks, [ui.md](ui.md) covers components and wording, and [routing.md](routing.md) covers where error files live.

## 1. Rules

1. **All input is checked with Zod on the server**, however it arrives: forms, action arguments, URLs or files.
2. **Every visible error message is a shadcn `Alert`.** Don't use toasts, browser pop-ups or loose red text for errors.
3. **Never show technical details**: no `error.message`, stack traces, error codes, field paths or database text.
4. **Expected problems are returned. Unexpected ones are thrown**, or caught in one shared place.
5. **Every message says what happened and what to do next**, in plain words.
6. **Never lose what someone typed.**
7. **Log unexpected errors on the server**, without personal data.

## 2. Two kinds of error

| | Expected | Unexpected |
| --- | --- | --- |
| Examples | Invalid input, wrong password, email already used, family is full | Database is down, a bug, a failed Mongoose validator |
| In code | Return an `ActionResult` | Let it throw |
| The person sees | The specific problem and how to fix it | A general message and Try again |
| Logged | No, except failed logins ([auth.md](auth.md#7-production)) | Yes |

Something that doesn't exist, or that the person may not see, is neither. Pages call `notFound()`, which shows `Empty`. See [section 7](#7-page-errors).

## 3. Zod schemas

Each feature has one schema file in `lib/validation/`. The browser and the server import the same schema, so they can't disagree.

```ts
// lib/validation/families.ts
import { z } from "zod";

export const familyInput = z.object({
  name: z
    .string({ error: "Enter a family name." })
    .trim()
    .min(1, { error: "Enter a family name." })
    .max(100, { error: "Use 100 characters or fewer for the family name." }),
});

export type FamilyInput = z.infer<typeof familyInput>;
```

```ts
// lib/validation/users.ts
import { z } from "zod";

const email = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Enter your email address.", abort: true })
  .max(254, { error: "Use an email address of 254 characters or fewer." })
  .pipe(z.email({ error: "Enter a full email address, like sam@example.com." }));

export const signupInput = z.object({
  name: z
    .string({ error: "Enter your name." })
    .trim()
    .min(1, { error: "Enter your name." })
    .max(100, { error: "Use 100 characters or fewer for your name." }),
  email,
  // Never trimmed: spaces are part of the password.
  password: z
    .string({ error: "Enter a password." })
    .min(5, { error: "Use at least 5 characters for your password." })
    .max(128, { error: "Use 128 characters or fewer for your password." }),
});
```

- **Write a message for every rule**, including the type itself and the whole object, as in `lib/validation/users.ts`. Zod's defaults, such as "Invalid input: expected string", are technical.
- **Name the field in the message.** Messages are listed together in one `Alert`, so "Too short" alone makes no sense.
- **Use `safeParse`, not `parse`.** `parse` throws, which turns a typing mistake into an unexpected error.
- **Use only the parsed result** (`result.data`), never the original input. Zod trims it and drops unknown fields.
- **Use Zod 4 syntax:** `{ error: "…" }` rather than `{ message: "…" }`, and `z.email()` rather than `z.string().email()`. Some examples in the Next.js docs still show the older form.
- **Get types from schemas** with `z.infer<typeof familyInput>`, rather than writing them twice.
- **Match the limits in the Mongoose models.** The browser can't import those files, because they load Mongoose. When building this, move shared limits such as `MAX_FAMILIES_PER_PHOTO` and `PHOTO_MIME_TYPES` to `lib/validation/limits.ts` and import them in both places.

### What each layer checks

| Layer | Checks | Purpose |
| --- | --- | --- |
| Browser | The shared schema, on submit | Fast feedback. Can be bypassed |
| `lib/data/` | The same schema, right after the session check | **The check that counts** |
| Mongoose | Types, limits, unique indexes | Safety net. If a validator fails here, a Zod rule is missing: treat it as a bug |

Rules that depend on other data, such as whether a family has room, belong in `lib/data/`, in the query's own filter so that simultaneous requests can't get past them.

### Other input

| Input | How to check it | If invalid |
| --- | --- | --- |
| ID from a URL or action | The shared `objectId` schema | Same as not found. No validation message |
| Query parameter | `z.enum(["full", "thumbnail"]).catch("full")` | Use the default |
| Several choices, such as families | An array in the typed input, checked with `z.array(objectId).max(20)` | Return a problem |
| Login password | Only that it isn't empty and is at most 128 characters | Never mention the signup rules at login |
| File | `z.file()` with `.max()` and `.mime()`, then check its contents | Return a problem for that file |

- **Don't trust a file's type.** `.mime()` reads what the browser claims, so the server must also read the image itself.
- **A photo can be at most 1 MB** (`1024 * 1024` bytes). Keep the number in `lib/validation/limits.ts` as `MAX_PHOTO_BYTES`. Check it in the browser before uploading, and again on the server. Reject larger photos; don't shrink them automatically.
- **Send one photo per Server Action call**, with the request limit raised to `"1.1mb"`. See [data-mutations.md](data-mutations.md#7-uploading-photos).

## 4. Returning problems

Every action, and every `lib/data/` function that changes something, returns the same type.

```ts
// lib/validation/result.ts
import type { ZodError } from "zod";

export type Problem = { field?: string; message: string };
export type Failure = { ok: false; problems: Problem[] };
export type ActionResult = { ok: true } | Failure;

/** A problem with the whole request, or with one named field. */
export function failed(message: string, field?: string): Failure {
  return { ok: false, problems: [{ field, message }] };
}

/** Turns a Zod error into problems, keeping the first for each field. */
export function invalid(error: ZodError): Failure {
  const byField = new Map<string | undefined, Problem>();
  for (const issue of error.issues) {
    // No path means the problem is with the whole input.
    const field = issue.path.length > 0 ? String(issue.path[0]) : undefined;
    if (!byField.has(field)) {
      byField.set(field, { field, message: issue.message });
    }
  }
  return { ok: false, problems: [...byField.values()] };
}
```

The data function checks the session, then the input, then does the work:

```ts
// lib/data/families.ts
export async function createFamily(input: unknown): Promise<ActionResult> {
  const viewerId = await requireViewerId();
  const parsed = familyInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  await connectToDatabase();
  await FamilyModel.create({
    name: parsed.data.name,
    ownerId: viewerId,
    members: [{ userId: viewerId }],
  });
  return { ok: true };
}
```

The action takes typed input, never `FormData`, and passes the result on. See [data-mutations.md](data-mutations.md).

```ts
// app/app/families/actions.ts
"use server";

export async function createFamilyAction(input: FamilyInput) {
  return runAction(async () => {
    const result = await createFamily(input);
    if (result.ok) refresh();
    return result;
  });
}
```

- **Return only `ok` and `problems`.** Never return the Zod error, the submitted values or a caught error.
- **Turn known database errors into problems** where they happen. For signup, error code `11000` becomes `failed("An account with this email already exists.", "email")`.
- **When an update matches nothing**, return `failed("This photo is no longer available.")`. The wording is the same whether it was deleted or belongs to someone else.

### Unexpected errors in actions

An error thrown by an action replaces the page with its error screen, and the person loses what they typed. `runAction` catches it instead.

```ts
// lib/actions/run-action.ts
import "server-only";
import { unstable_rethrow } from "next/navigation";

export async function runAction(
  work: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await work();
  } catch (error) {
    // redirect() and notFound() work by throwing. Let Next.js handle them.
    unstable_rethrow(error);
    logError("action", error);
    return failed("Something went wrong on our side. Try again.");
  }
}
```

- `unstable_rethrow` must be the first line of the `catch`. Without it, an expired session shows an error instead of going to `/login`. Its name means the API may change, so check it when upgrading Next.js.
- Every action uses `runAction`. Login and signup also have a `catch` inside it, shown in [auth.md](auth.md#login), to recognize NextAuth's errors.

## 5. Showing errors

One component displays every form problem.

```tsx
// components/form-alert.tsx
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Problem } from "@/lib/validation/result";

/** `id` must match the prefix used for the form's input IDs. */
export function FormAlert({ id, problems }: { id: string; problems: Problem[] }) {
  if (problems.length === 0) return null;

  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>
        {problems.some((problem) => problem.field)
          ? "Check your details"
          : "That didn't work"}
      </AlertTitle>
      <AlertDescription>
        <ul>
          {problems.map(({ field, message }) => (
            <li key={field ?? message} id={`${id}-${field ?? "form"}-problem`}>
              {field ? <a href={`#${id}-${field}`}>{message}</a> : message}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
```

| Problem | Where the `Alert` goes |
| --- | --- |
| Form or field | Above the first field, inside the dialog if there is one |
| Button outside a form | Next to the button |
| Some files in an upload | One `Alert` in the upload dialog, naming each file and its problem. The file's `Item` shows "Failed", with Retry only if trying again could work |
| Part of a page | In place of that part |
| Whole page | In place of the page, inside the app shell |

- **Mark each invalid field too:** `data-invalid` on its `Field`, and `aria-invalid` and `aria-describedby` on its input. Color marks the field; the `Alert` holds the words. Don't also show `FieldError`.
- **Use `variant="destructive"` for errors only.**
- **Don't hide an error automatically.** Remove it when it is fixed or the form is sent again.
- **`Alert` already has `role="alert"`**, so screen readers announce it when it appears. Don't add another live region for the same message.
- **Put Try again below the message**, not in `AlertAction`, which leaves too little room for that label.

`AlertDialog` is for confirming an action, such as deleting. It never reports an error.

## 6. Forms

```tsx
"use client";

export function CreateFamilyForm({ onCreated }: { onCreated: () => void }) {
  const id = useId();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isPending, startTransition] = useTransition();
  const nameIsInvalid = problems.some(({ field }) => field === "name");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = familyInput.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!input.success) {
      showProblems(form, invalid(input.error).problems);
      return;
    }

    setProblems([]);
    startTransition(async () => {
      const result = await submit(() => createFamilyAction(input.data));
      if (result.ok) onCreated();
      else showProblems(form, result.problems);
    });
  }

  function showProblems(form: HTMLFormElement, next: Problem[]) {
    setProblems(next);
    const field = next.find((problem) => problem.field)?.field;
    const input = field ? form.elements.namedItem(field) : null;
    if (input instanceof HTMLElement) input.focus();
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit}>
      <FieldGroup>
        <FormAlert id={id} problems={problems} />
        <Field data-invalid={nameIsInvalid || undefined}>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input
            id={`${id}-name`}
            name="name"
            required
            aria-invalid={nameIsInvalid || undefined}
            aria-describedby={nameIsInvalid ? `${id}-name-problem` : undefined}
          />
        </Field>
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          Create family
        </Button>
      </FieldGroup>
    </form>
  );
}
```

`submit` handles the one failure the server can't report, which is not being reached:

```ts
// lib/validation/submit.ts
import { unstable_rethrow } from "next/navigation";

export async function submit(
  action: () => Promise<ActionResult>,
): Promise<ActionResult> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return failed(
      "We couldn't reach the server. Check your connection and try again. If it keeps happening, reload the page.",
    );
  }
}
```

- **Use `onSubmit`, not `<form action={…}>`.** React clears a form after its `action` finishes, even when it failed. The cost is that forms need JavaScript to work.
- **Keep `method="post"`**, so passwords can't end up in the URL if someone submits before the page is ready.
- **Keep `noValidate`.** Otherwise the browser shows its own pop-up messages instead of our `Alert`. Keep `required` for screen readers.
- **Recheck as people correct a field.** Once a field is marked, parse the form again when it changes and drop its problem when it is fixed. Don't report new problems until the next submit.
- **Use `useId` for IDs.** Hidden pages stay in the document, so fixed IDs can clash.
- **Clear problems when the route is hidden**, in a `useLayoutEffect` cleanup. See [ui.md](ui.md#10-nextjs-behavior).

These shared parts are in `useValidatedForm` in `hooks/use-validated-form.ts`. Use it for every form rather than copying the example. It passes the parsed, typed input to the action; see [data-mutations.md](data-mutations.md#forms).

## 7. Page errors

| File or function | Catches | Shows |
| --- | --- | --- |
| `catchError()` from `next/error` | One part of a page, such as the photo grid | `Alert` with Try again |
| `app/app/error.tsx` | Anything else in a signed-in page | `Alert` with Try again, inside the app shell |
| `app/error.tsx` | Public pages, and the app shell itself | `Alert` with Try again |
| `app/global-error.tsx` | The root layout | `Alert` with Try again. It needs its own `<html>` and `<body>`, and must import `globals.css` |
| `not-found.tsx` | `notFound()` and unknown URLs | `Empty`, not `Alert` |

```tsx
// app/app/error.tsx
"use client";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <Alert variant="destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load this page</AlertTitle>
        <AlertDescription>
          Something went wrong on our side. Try again in a moment.
        </AlertDescription>
      </Alert>
      <Button variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
```

- **Never render the `error` prop.** The Next.js docs' examples show `error.message`. In production that text is hidden for server errors, but not for errors thrown in the browser.
- **Use `retry`, not `reset`.** `reset` doesn't load the data again.
- **Prefer the smallest boundary**, so one failed section doesn't take the page with it.
- **Error boundaries don't catch errors in event handlers.** Catch those and show an `Alert`.

### Route handlers

Return a status code and, at most, a short plain message.

| Status | When |
| --- | --- |
| 400 | The request is invalid |
| 401 | Not logged in |
| 404 | Doesn't exist, or isn't theirs. Never use 403, which reveals that it exists |
| 500 | Unexpected. Log it and send no details |

## 8. Writing messages

| Situation | Write | Not |
| --- | --- | --- |
| Missing field | Enter a family name. | Required |
| Too short | Use at least 5 characters for your password. | String must contain at least 5 character(s) |
| Failed login | Email or password is incorrect. | User not found |
| Email in use | An account with this email already exists. | E11000 duplicate key error |
| File too large | beach.jpg is too large. Choose a photo of 1 MB or less. | 413 Payload Too Large |
| Gone or not theirs | This photo is no longer available. | Forbidden |
| Server problem | Something went wrong on our side. Try again. | MongoServerSelectionError |
| No connection | We couldn't reach the server. Check your connection and try again. | Failed to fetch |

- Use sentence case and full sentences, without "Error:", "Oops" or exclamation marks.
- Don't blame the person: "Enter a full email address", not "You entered an invalid email".
- Say "Try again" only if that could work.
- Never reveal whether a private photo exists, which half of a login was wrong, or that a login limit was reached.

## 9. Logging

```ts
// lib/log-error.ts
import "server-only";

/** Logs where an error happened, without its message. */
export function logError(source: string, error: unknown) {
  const details = error instanceof Error ? error : undefined;
  console.error({
    source,
    name: details?.name ?? typeof error,
    code: details && "code" in details ? details.code : undefined,
    digest: details && "digest" in details ? details.digest : undefined,
    stack: details && locations(details),
  });
}

// Matches "at save (/app/file.js:1:2)" and "at JSON.parse (<anonymous>)".
const LOCATION = /^\s+at .*(:\d+:\d+\)?|\((<anonymous>|native|index \d+)\))$/;

/** The stack's code locations, without the message it starts with. */
function locations({ message, stack = "" }: Error): string[] {
  const start = stack.indexOf(message);
  const trace = start < 0 ? stack : stack.slice(start + message.length);
  return trace.split("\n").filter((line) => LOCATION.test(line));
}
```

- **Leave out `error.message`.** MongoDB's duplicate-key message contains the person's email, and Mongoose's validation messages can contain what they typed. `stack` starts with the message, so remove it and keep only lines that end in a code location.
- **Report uncaught server errors** from `onRequestError` in `instrumentation.ts`, by calling `logError(context.routePath, error)`. Don't log its `request` argument: the headers contain the session cookie.
- **Errors caught by our own code never reach `onRequestError`**, which is why `runAction` logs them itself. Route handlers with a `catch` must do the same.
- **Never log** form data, passwords, tokens, emails or captions.
- **Use the digest to trace page errors.** Next.js gives the browser and the server log the same code. Report it from the error boundary if a monitoring service is added; don't show it on screen.

## 10. Done checklist

**Validation**

- [ ] The schema is in `lib/validation/` and used by both the browser and `lib/data/`.
- [ ] Calling the action directly with missing, extra, too long and wrong-type values returns problems and saves nothing.
- [ ] Every rule has its own message that makes sense without seeing the field.

**Errors**

- [ ] Every error appears in an `Alert`, with invalid fields marked and the first one focused.
- [ ] With the database stopped, pages and forms show a general message and nothing technical.
- [ ] Offline, submitting a form shows the connection message.
- [ ] After every failure, what was typed is still there and the button works again.
- [ ] An expired session leads to `/login`, not an error message.
- [ ] VoiceOver reads the `Alert`, including when the same error happens twice.
- [ ] The server log has no emails, form data or cookies.
- [ ] These were checked with `npm run build` and `npm run start`, because development mode shows extra error details.
- [ ] `npm run lint` and `npm run build` pass.

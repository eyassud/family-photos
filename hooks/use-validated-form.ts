import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { ZodType } from "zod";
import {
  invalid,
  type ActionResult,
  type Problem,
} from "@/lib/validation/result";
import { submit } from "@/lib/validation/submit";

/**
 * Checks a form with its schema, sends it to a Server Action, and tracks the
 * problems to show. See docs/errors-and-validation.md.
 */
export function useValidatedForm<Input>({
  schema,
  action,
}: {
  schema: ZodType<Input>;
  action: (input: Input) => Promise<ActionResult>;
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isPending, startTransition] = useTransition();

  // Routes are hidden rather than unmounted on navigation, so clear the form
  // to avoid leaving a typed password in the page.
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => {
      form?.reset();
      setProblems([]);
    };
  }, []);

  // The only place FormData is used. Keeps one value per name, so forms with
  // several checkboxes should build their input from state instead.
  function parse(form: HTMLFormElement) {
    return schema.safeParse(Object.fromEntries(new FormData(form)));
  }

  function showProblems(form: HTMLFormElement, next: Problem[]) {
    setProblems(next);
    const field = next.find((problem) => problem.field)?.field;
    const input = field ? form.elements.namedItem(field) : null;
    if (input instanceof HTMLElement) input.focus();
  }

  // Not `<form action>`: React clears the form after an action, even if it
  // failed.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const form = event.currentTarget;
    const input = parse(form);
    if (!input.success) {
      showProblems(form, invalid(input.error).problems);
      return;
    }

    setProblems([]);
    startTransition(async () => {
      const result = await submit(() => action(input.data));
      if (!result.ok) showProblems(form, result.problems);
    });
  }

  /** Updates a marked field as it is corrected, without adding new problems. */
  function onChange(event: ChangeEvent<HTMLFormElement>) {
    const name = (event.target as unknown as HTMLInputElement).name;
    if (!problems.some(({ field }) => field === name)) return;

    const input = parse(event.currentTarget);
    const current = input.success
      ? undefined
      : invalid(input.error).problems.find(({ field }) => field === name);
    setProblems((previous) =>
      previous.flatMap((problem) =>
        problem.field === name ? (current ? [current] : []) : [problem],
      ),
    );
  }

  function isInvalid(name: string): boolean {
    return problems.some(({ field }) => field === name);
  }

  return { id, formRef, problems, isPending, isInvalid, onSubmit, onChange };
}

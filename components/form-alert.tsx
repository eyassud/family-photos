import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Problem } from "@/lib/validation/result";

/** Lists a form's problems. `id` is the prefix of the form's input IDs. */
export function FormAlert({
  id,
  problems,
}: {
  id: string;
  problems: Problem[];
}) {
  if (problems.length === 0) return null;

  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>
        {problems.some(({ field }) => field)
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

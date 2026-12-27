"use client";

import { useLayoutEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { ZodType } from "zod";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { useValidatedForm } from "@/hooks/use-validated-form";
import type { ActionResult } from "@/lib/validation/result";

export type AuthField = {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  description?: string;
};

/** The form shared by login and signup. */
export function AuthForm<Input>({
  fields,
  submitLabel,
  schema,
  action,
}: {
  fields: AuthField[];
  submitLabel: string;
  schema: ZodType<Input>;
  action: (input: Input) => Promise<ActionResult>;
}) {
  const { id, formRef, problems, isPending, isInvalid, onSubmit, onChange } =
    useValidatedForm({ schema, action });

  return (
    <form
      ref={formRef}
      // Keeps credentials out of the URL if submitted before hydration.
      method="post"
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
    >
      <FieldGroup>
        <FormAlert id={id} problems={problems} />
        {fields.map(({ name, label, type, autoComplete, description }) => {
          const invalid = isInvalid(name) || undefined;
          const inputId = `${id}-${name}`;
          const describedBy = [
            invalid && `${inputId}-problem`,
            description && `${inputId}-description`,
          ].filter(Boolean);
          const inputProps = {
            id: inputId,
            name,
            autoComplete,
            required: true,
            "aria-invalid": invalid,
            "aria-describedby": describedBy.join(" ") || undefined,
          };

          return (
            <Field key={name} data-invalid={invalid}>
              <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
              {type === "password" ? (
                <PasswordInput {...inputProps} />
              ) : (
                <Input type={type} {...inputProps} />
              )}
              {description ? (
                <FieldDescription id={`${inputId}-description`}>
                  {description}
                </FieldDescription>
              ) : null}
            </Field>
          );
        })}
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          {submitLabel}
        </Button>
      </FieldGroup>
    </form>
  );
}

function PasswordInput(props: React.ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);

  // Return to a masked password when the route is hidden.
  useLayoutEffect(() => () => setVisible(false), []);

  return (
    <InputGroup>
      <InputGroupInput type={visible ? "text" : "password"} {...props} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-sm"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-controls={props.id}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? (
            <EyeOff aria-hidden="true" />
          ) : (
            <Eye aria-hidden="true" />
          )}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

"use client";

import { signup } from "@/app/(auth)/actions";
import { MIN_PASSWORD_LENGTH, signupInput } from "@/lib/validation/users";
import { AuthForm, type AuthField } from "./auth-form";

const fields: AuthField[] = [
  { name: "name", label: "Name", type: "text", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "new-password",
    description: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  },
];

export function SignupForm() {
  return (
    <AuthForm
      fields={fields}
      submitLabel="Create account"
      schema={signupInput}
      action={signup}
    />
  );
}

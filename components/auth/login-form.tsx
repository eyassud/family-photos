"use client";

import { login } from "@/app/(auth)/actions";
import { loginInput, type LoginInput } from "@/lib/validation/users";
import { AuthForm, type AuthField } from "./auth-form";

const fields: AuthField[] = [
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "current-password",
  },
];

// Read when submitting, so the page itself doesn't depend on the URL. The
// server only accepts addresses under /app on this site.
function loginAndReturn(input: LoginInput) {
  const params = new URLSearchParams(window.location.search);
  return login(input, params.get("callbackUrl"));
}

export function LoginForm() {
  return (
    <AuthForm
      fields={fields}
      submitLabel="Log in"
      schema={loginInput}
      action={loginAndReturn}
    />
  );
}

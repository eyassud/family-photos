import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { PasswordField, TextField } from "@/components/auth/fields";

export const metadata: Metadata = {
  title: "Sign up | Family Photos",
  description: "Create an account to share photos with your family.",
};

export default function SignupPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        Create your account
      </h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Keep your family&apos;s photos together in one place.
      </p>
      <AuthForm submitLabel="Create account">
        <TextField label="Name" name="name" autoComplete="name" />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
        />
        <PasswordField
          autoComplete="new-password"
          minLength={15}
          hint="Use at least 15 characters."
        />
      </AuthForm>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Log in
        </Link>
      </p>
    </>
  );
}

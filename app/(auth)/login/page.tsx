import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { PasswordField, TextField } from "@/components/auth/fields";

export const metadata: Metadata = {
  title: "Log in | Family Photos",
  description: "Log in to see your family's photos.",
};

export default function LoginPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Log in to see your family&apos;s photos.
      </p>
      <AuthForm submitLabel="Log in">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
        />
        <PasswordField autoComplete="current-password" />
      </AuthForm>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        New here?{" "}
        <Link
          href="/signup"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </>
  );
}

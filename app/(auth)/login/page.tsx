import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to see your family's photos.",
};

export default function LoginPage() {
  return (
    <AuthCard
      title="Welcome back"
      description="Log in to see your family's photos."
      footer={{
        text: "New here?",
        label: "Create an account",
        href: "/signup",
      }}
    >
      <LoginForm />
    </AuthCard>
  );
}

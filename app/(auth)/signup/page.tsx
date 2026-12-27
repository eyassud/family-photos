import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create an account to share photos with your family.",
};

export default function SignupPage() {
  return (
    <AuthCard
      title="Create your account"
      description="Keep your family's photos together in one place."
      footer={{
        text: "Already have an account?",
        label: "Log in",
        href: "/login",
      }}
    >
      <SignupForm />
    </AuthCard>
  );
}

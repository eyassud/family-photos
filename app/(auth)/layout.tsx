import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewerId } from "@/lib/data/viewer";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center gap-6 p-4 md:p-6">
      <Suspense fallback={null}>
        <RedirectIfLoggedIn />
      </Suspense>
      <p className="text-center text-lg font-semibold">Family Photos</p>
      {children}
    </main>
  );
}

// For convenience only, so it is fine that layouts don't run every time.
async function RedirectIfLoggedIn() {
  if (await getViewerId()) redirect("/app/photos");
  return null;
}

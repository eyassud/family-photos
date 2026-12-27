"use client";

import { PageError } from "@/components/page-error";

export default function RootError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col justify-center p-4 md:p-6">
      <PageError retry={retry} />
    </main>
  );
}

"use client";

import { PageError } from "@/components/page-error";
import "./globals.css";

// Replaces the root layout, so it needs its own document.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | Family Photos</title>
        <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col justify-center p-4 md:p-6">
          <PageError retry={retry} />
        </main>
      </body>
    </html>
  );
}

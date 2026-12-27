"use client";

import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Shown by the error.tsx files. Never displays the error itself. */
export function PageError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <Alert variant="destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load this page</AlertTitle>
        <AlertDescription>
          Something went wrong on our side. Try again in a moment.
        </AlertDescription>
      </Alert>
      <Button variant="outline" size="lg" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}

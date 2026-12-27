"use client";

import { useState, useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Problem } from "@/lib/validation/result";
import { submit } from "@/lib/validation/submit";

export function LogoutButton() {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setProblems([]);
    startTransition(async () => {
      const result = await submit(logout);
      if (result.ok) {
        // A full page load, so the next person can't see pages Next.js kept.
        window.location.replace("/login");
      } else {
        setProblems(result.problems);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        variant="outline"
        size="lg"
        disabled={isPending}
        onClick={handleClick}
      >
        {isPending ? <Spinner data-icon="inline-start" /> : null}
        Log out
      </Button>
      <FormAlert id="logout" problems={problems} />
    </div>
  );
}

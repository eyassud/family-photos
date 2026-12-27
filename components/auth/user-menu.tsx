"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { useLayoutEffect, useState, useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { FormAlert } from "@/components/form-alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { Problem } from "@/lib/validation/result";
import { submit } from "@/lib/validation/submit";

/** The logged-in user's details and logout. Place it in a wrapping flex row. */
export function UserMenu({
  name = "Account",
  email,
}: {
  name?: string;
  email?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [isPending, startTransition] = useTransition();

  // Next.js hides routes instead of unmounting them, which would keep it open.
  useLayoutEffect(() => () => setIsOpen(false), []);

  function handleLogout() {
    setProblems([]);
    startTransition(async () => {
      const result = await submit(logout);
      if (result.ok) {
        // A full page load, so the next person can't see pages Next.js kept.
        window.location.replace("/login");
      } else {
        setProblems(result.problems);
        setIsOpen(false);
      }
    });
  }

  return (
    <>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="lg"
              className="px-1"
              aria-label={`${name}, account menu`}
            />
          }
        >
          <Avatar aria-hidden="true">
            <AvatarFallback className="text-foreground">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-40 truncate sm:block">{name}</span>
          <ChevronDown aria-hidden="true" className="hidden sm:block" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <p className="text-sm font-medium wrap-anywhere text-foreground">
                {name}
              </p>
              {email ? <p className="wrap-anywhere">{email}</p> : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="py-2"
            closeOnClick={false}
            disabled={isPending}
            onClick={handleLogout}
          >
            {isPending ? <Spinner /> : <LogOut aria-hidden="true" />}
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {problems.length > 0 ? (
        <div className="basis-full">
          <FormAlert id="logout" problems={problems} />
        </div>
      ) : null}
    </>
  );
}

/** "Sam Lee Jones" becomes "SJ". */
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // Spreading keeps characters such as emoji whole.
  return ends.map((word) => [...word][0] ?? "").join("").toUpperCase();
}

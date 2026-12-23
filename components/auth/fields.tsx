"use client";

import { useId, useLayoutEffect, useState } from "react";

const inputClass =
  "h-11 w-full rounded-lg border border-zinc-400 bg-transparent px-3 text-base outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/40 user-invalid:border-red-600 dark:border-zinc-600 dark:user-invalid:border-red-400";

export function TextField({
  label,
  name,
  type = "text",
  autoComplete,
}: {
  label: string;
  name: string;
  type?: "text" | "email";
  autoComplete: string;
}) {
  const id = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        className={inputClass}
      />
    </div>
  );
}

export function PasswordField({
  autoComplete,
  minLength,
  hint,
}: {
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  hint?: string;
}) {
  const id = useId();
  const hintId = useId();
  const [visible, setVisible] = useState(false);

  // Return to a masked password when the route is hidden.
  useLayoutEffect(() => () => setVisible(false), []);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        Password
      </label>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={hint ? hintId : undefined}
          required
          className={`${inputClass} pr-16`}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-controls={id}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:text-foreground focus-visible:outline-2 focus-visible:outline-emerald-600 dark:text-zinc-400"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-zinc-600 dark:text-zinc-400">
          {hint}
        </p>
      )}
    </div>
  );
}

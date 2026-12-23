"use client";

// Routes are hidden rather than unmounted on navigation, so clear the fields
// explicitly to avoid leaving a typed password in the DOM.
function resetOnHide(form: HTMLFormElement | null) {
  return () => form?.reset();
}

export function AuthForm({
  submitLabel,
  children,
}: {
  submitLabel: string;
  children: React.ReactNode;
}) {
  return (
    <form
      ref={resetOnHide}
      // Keeps credentials out of the URL if submitted before hydration.
      method="post"
      // TODO: connect to authentication.
      onSubmit={(event) => event.preventDefault()}
      className="mt-8 flex flex-col gap-5"
    >
      {children}
      <button
        type="submit"
        className="mt-1 h-11 rounded-lg bg-emerald-800 px-4 font-medium text-white transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-700 dark:hover:bg-emerald-800"
      >
        {submitLabel}
      </button>
    </form>
  );
}

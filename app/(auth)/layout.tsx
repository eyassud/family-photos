import { PhotoStack } from "@/components/auth/photo-stack";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid flex-1 font-sans lg:grid-cols-2">
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <p className="text-base font-semibold tracking-tight">Family Photos</p>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          {children}
        </div>
      </main>
      <aside
        aria-hidden="true"
        className="hidden items-center justify-center overflow-hidden bg-emerald-900 lg:flex dark:bg-emerald-950"
      >
        <PhotoStack />
      </aside>
    </div>
  );
}

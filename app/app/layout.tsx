import { AppNavbar } from "@/components/app-navbar";

// Doesn't protect anything: layouts don't run on every navigation. Each page
// checks the session itself.
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-svh flex-col">
      <AppNavbar />
      <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">{children}</main>
    </div>
  );
}

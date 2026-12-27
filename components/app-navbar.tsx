import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/auth/user-menu";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { getProfile } from "@/lib/data/profile";

export function AppNavbar() {
  return (
    <header>
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2 md:px-6">
        <Link href="/app/photos" className="text-lg font-semibold">
          Family Photos
        </Link>
        <Suspense fallback={<Skeleton className="h-9 w-10 sm:w-40" />}>
          <ProfileMenu />
        </Suspense>
      </div>
      <Separator />
    </header>
  );
}

async function ProfileMenu() {
  // Without an account, still offer logout. Redirecting to /login would loop,
  // because it sends anyone with an active session back here.
  const profile = await getProfile();
  return <UserMenu name={profile?.name} email={profile?.email} />;
}

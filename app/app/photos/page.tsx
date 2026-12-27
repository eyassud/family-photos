import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewerId } from "@/lib/data/viewer";

export const metadata: Metadata = { title: "My photos" };

export default function PhotosPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">My photos</h1>
      <Suspense fallback={<Skeleton className="w-full flex-1" />}>
        <Photos />
      </Suspense>
    </>
  );
}

// TODO: list the viewer's photos once they can be uploaded.
async function Photos() {
  await requireViewerId();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <h2>No photos yet</h2>
        </EmptyTitle>
        <EmptyDescription>
          Photos you add will appear here. Only you can see them until you
          share them.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

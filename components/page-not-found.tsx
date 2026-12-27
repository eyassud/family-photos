import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

/** The same message for "doesn't exist" and "not yours". */
export function PageNotFound() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <h1>Page not found</h1>
        </EmptyTitle>
        <EmptyDescription>
          This page doesn&apos;t exist, or you don&apos;t have access to it.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link
          href="/app/photos"
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          Go to your photos
        </Link>
      </EmptyContent>
    </Empty>
  );
}

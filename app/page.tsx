import { redirect } from "next/navigation";

// Only redirects, so there is no instant UI for Next.js to check.
export const instant = false;

export default function HomePage() {
  redirect("/app/photos");
}

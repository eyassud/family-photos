import Link from "next/link";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";

/** The card shared by login and signup, with a link to the other page. */
export function AuthCard({
  title,
  description,
  footer,
  children,
}: {
  title: string;
  description: string;
  footer: { text: string; label: string; href: "/login" | "/signup" };
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent>{children}</CardContent>
      <CardFooter>
        <p className="text-sm">
          {footer.text}{" "}
          <Link
            href={footer.href}
            className="font-medium underline underline-offset-4"
          >
            {footer.label}
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

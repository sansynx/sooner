import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { currentUser } from "@/server/session";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Store sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  // An unconfigured or unreachable auth service must still show the form, not a 500 page.
  const user = reason === "no-store" ? null : await currentUser().catch(() => null);
  if (user) redirect("/store");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 py-10 text-center">
      <Link href="/" aria-label="Sooner home">
        <Wordmark />
      </Link>
      <h1 className="mt-10 text-[2.25rem] leading-tight font-semibold tracking-[-0.03em]">
        Store sign in
      </h1>
      <p className="mt-3 text-[1.0625rem] text-ink-2">
        Staff sign in to receive stock, mark it down and run the till.
      </p>
      {reason === "no-store" && (
        <p role="alert" className="mt-4 text-[0.9375rem] text-ink-2">
          Your account is not linked to a store yet. Ask a store owner to add you.
        </p>
      )}
      {reason === "demo" && (
        <p role="alert" className="mt-4 text-[0.9375rem] text-ink-2">
          The demo sign-in is not available right now. Use your own email and password.
        </p>
      )}
      <SignInForm />
      <p className="mt-4 text-[0.9375rem] text-ink-3">
        Shoppers do not need an account. Receipt codes open on your own phone.
      </p>
      <nav aria-label="Legal" className="mt-8 flex gap-6 text-[0.9375rem] text-ink-2">
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
        <Link href="/terms" className="underline underline-offset-4">
          Terms
        </Link>
      </nav>
    </main>
  );
}

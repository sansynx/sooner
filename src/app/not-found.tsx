import Link from "next/link";
import { Wordmark } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[40rem] px-4 py-10">
      <Wordmark />
      <h1 className="mt-8 text-[2.25rem]">We cannot find that page</h1>
      <p className="mt-2">The link may be old or mistyped.</p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-12 items-center rounded-field border border-gold bg-gold px-4 font-semibold text-on-gold"
      >
        Go to my pantry
      </Link>
    </main>
  );
}

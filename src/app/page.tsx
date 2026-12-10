import { ArrowRight, ScanLine, Store, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { Icon } from "@/components/ui/icon";
import { demoSignIn } from "@/server/demo";
import { demoAvailable } from "@/server/demo-config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

const ACTION =
  "press inline-flex min-h-12 items-center justify-center gap-2 rounded-chip px-5 text-[1rem] font-semibold";

function Persona({
  icon,
  kicker,
  title,
  body,
  children,
}: {
  icon: typeof Store;
  kicker: string;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-[1.75rem] bg-s1 p-6 min-[430px]:p-8">
      <span className="grid size-12 place-items-center rounded-tile bg-gold-tint text-gold">
        <Icon icon={icon} className="size-6" />
      </span>
      <p className="mt-6 text-[0.8125rem] font-medium tracking-[0.01em] text-ink-2">{kicker}</p>
      <h2 className="mt-1 text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
        {title}
      </h2>
      <p className="mt-3 text-[1.0625rem] text-ink-2">{body}</p>
      <div className="mt-auto flex flex-col gap-3 pt-8">{children}</div>
    </section>
  );
}

export default function Landing() {
  const demo = demoAvailable();
  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-[68rem] px-4 pt-6 pb-16 min-[430px]:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <Wordmark />
          <nav aria-label="Legal" className="flex gap-5 text-[0.9375rem] text-ink-2">
            <Link href="/privacy" className="underline underline-offset-4">
              Privacy
            </Link>
            <Link href="/terms" className="underline underline-offset-4">
              Terms
            </Link>
          </nav>
        </header>
        <main>
          <div className="mx-auto mt-14 max-w-[40rem] text-center lg:mt-20">
            <h1 className="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.035em] min-[430px]:text-[3.25rem] lg:text-[4rem]">
              Sell it sooner.
              <br />
              <span className="text-gold">Use it sooner.</span>
            </h1>
            <p className="mt-5 text-[1.125rem] text-ink-2">
              Stores mark food down before its date. Shoppers get a reminder before it runs out.
              Pick your side to see it.
            </p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:mt-16 lg:gap-8">
            <Persona
              icon={ScanLine}
              kicker="For shoppers"
              title="I bought food"
              body="Scan the QR on your receipt. Your pantry and reminders stay on this device. No account, nothing sent to us."
            >
              <Link href="/shop" className={`${ACTION} gold hover:bg-gold-press`}>
                Open my pantry
                <Icon icon={ArrowRight} className="size-5" />
              </Link>
              <Link href="/deals/store" className={`${ACTION} bg-s2 text-ink`}>
                <Icon icon={Tag} className="size-5" />
                See rescue deals
              </Link>
            </Persona>
            <Persona
              icon={Store}
              kicker="For stores"
              title="I run a store"
              body="Receive stock, see what expires first, approve markdowns, run the till and sign receipts. Try the seeded demo store, Marlow Road Market."
            >
              {demo.owner && (
                <form action={demoSignIn}>
                  <input type="hidden" name="role" value="owner" />
                  <button type="submit" className={`${ACTION} gold w-full hover:bg-gold-press`}>
                    Try the demo as the owner
                    <Icon icon={ArrowRight} className="size-5" />
                  </button>
                </form>
              )}
              {demo.staff && (
                <form action={demoSignIn}>
                  <input type="hidden" name="role" value="staff" />
                  <button type="submit" className={`${ACTION} w-full bg-s2 text-ink`}>
                    Try the demo as till staff
                  </button>
                </form>
              )}
              <Link
                href="/store/sign-in"
                className={`${ACTION} ${demo.owner ? "text-ink-2 underline underline-offset-4" : "gold hover:bg-gold-press"}`}
              >
                Store sign in
              </Link>
            </Persona>
          </div>
          <p className="mx-auto mt-10 max-w-[44rem] text-center text-[0.9375rem] text-ink-3">
            The demo store holds example data only. To see both sides together, sign in as the
            owner, sell something at the till, then scan the receipt QR from the shopper side.
          </p>
        </main>
      </div>
    </div>
  );
}

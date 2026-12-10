import { cn } from "./cn";

/** A quiet placeholder block. The pulse is opacity only and stops under Reduce motion. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-tile bg-s2", className)} />;
}

/** Shown while the store opens from the browser, shaped like the Today screen so nothing jumps. */
export function ConsoleSkeleton() {
  return (
    <div className="min-h-dvh px-4 pt-4 md:pr-6 md:pl-[6rem]" role="status" aria-live="polite">
      <span className="sr-only">Opening your store…</span>
      <div className="fixed top-3 bottom-3 left-3 hidden w-[4.5rem] rounded-rail bg-s1 md:block" />
      <div className="mx-auto max-w-[110rem]">
        <Skeleton className="mb-6 h-10 w-48" />
        <div className="grid gap-4 md:grid-cols-12">
          <Skeleton className="h-44 rounded-card md:col-span-5" />
          <Skeleton className="h-44 rounded-card md:col-span-7" />
        </div>
        <Skeleton className="mt-8 h-72 rounded-card" />
      </div>
    </div>
  );
}

/** Rows for lists that fill in once data arrives. */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="divide-y divide-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 py-2">
          <Skeleton className="size-10 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

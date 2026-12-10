import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

/** Decorative icon sized in em so it scales with comfort text size. */
export function Icon({ icon: Glyph, className }: { icon: LucideIcon; className?: string }) {
  return (
    <Glyph aria-hidden strokeWidth={1.75} className={cn("size-[1.25em] shrink-0", className)} />
  );
}

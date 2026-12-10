import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export { Card } from "@/components/ui/card";
export { Empty } from "@/components/ui/empty";

export const inputClass =
  "min-h-12 w-full rounded-field bg-s2 px-4 outline-offset-2 hover:bg-s3 focus:outline-2 focus:outline-gold in-data-[density=compact]:min-h-10";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed as children
    <label className="block">
      <span className="mb-1 block text-[0.8125rem] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.8125rem] text-ink-3">{hint}</span>}
    </label>
  );
}

export function TextInput(props: ComponentProps<"input">) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

/** Page-level actions, right-aligned under the shell header. */
export function PageActions({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{children}</div>;
}

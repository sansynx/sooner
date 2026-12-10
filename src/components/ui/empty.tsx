import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./icon";

/** An empty state: centred, one line of guidance and an optional action. */
export function Empty({
  message,
  children,
  icon,
}: {
  message: string;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
      {icon && (
        <span className="grid size-11 place-items-center rounded-tile bg-s2 text-ink-2">
          <Icon icon={icon} />
        </span>
      )}
      <p className="max-w-[32ch] text-ink-2">{message}</p>
      {children}
    </div>
  );
}

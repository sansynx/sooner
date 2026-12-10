import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/icon";

/**
 * primary: champagne, one per screen. secondary: glass, for use on the floating layer.
 * plain: raised content-layer capsule. tint: champagne-tinted affirmative. text: tertiary.
 */
type Variant = "primary" | "secondary" | "plain" | "tint" | "text";

const VARIANTS: Record<Variant, string> = {
  primary: "gold font-semibold hover:bg-gold-press",
  secondary: "glass font-semibold",
  plain: "bg-s2 text-ink font-semibold hover:bg-s3",
  tint: "bg-gold-tint text-gold font-semibold",
  text: "text-gold font-semibold hover:bg-s2",
};

type Size = "bare" | "sm" | "md" | "tall" | "lg";

const SIZES: Record<Size, string> = {
  bare: "",
  tall: "min-h-14 px-5",
  sm: "min-h-9 px-3 text-[0.8125rem]",
  md: "min-h-12 px-5",
  lg: "min-h-16 px-6 text-[1.125rem]",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  children?: ReactNode;
};

export function GlassButton({
  variant = "plain",
  size = "md",
  icon,
  className,
  children,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={cn(
        "press inline-flex items-center justify-center gap-2 rounded-chip disabled:cursor-not-allowed disabled:opacity-50 in-data-[density=compact]:min-h-10",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {icon && <Icon icon={icon} />}
      {children}
    </button>
  );
}

/** Icon-only round button. Always carries a label (tooltip and accessible name). */
export function IconButton({
  icon,
  label,
  tone = "ghost",
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: LucideIcon;
  label: string;
  tone?: "ghost" | "gold" | "raised";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "press inline-grid size-11 shrink-0 place-items-center rounded-chip disabled:opacity-50",
        tone === "gold" && "bg-gold-tint text-gold hover:bg-gold hover:text-on-gold",
        tone === "raised" && "bg-s2 text-ink hover:bg-s3",
        tone === "ghost" && "text-ink-2 hover:bg-s2 hover:text-ink",
        className,
      )}
      {...rest}
    >
      <Icon icon={icon} />
    </button>
  );
}

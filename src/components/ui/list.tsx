import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/icon";

/** Inset grouped list: a rounded card of rows separated by hairlines. */
export function InsetList({
  title,
  children,
  footer,
  className,
}: {
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mt-6", className)}>
      {title && (
        <h2 className="mb-2 px-2 text-[0.8125rem] font-medium tracking-[0.01em] text-ink-2">
          {title}
        </h2>
      )}
      <ul className="overflow-hidden rounded-[1.5rem] bg-s1 px-4 [&>li:not(:first-child)]:border-t [&>li:not(:first-child)]:border-line">
        {children}
      </ul>
      {footer && <p className="mt-2 px-2 text-[0.8125rem] text-ink-3">{footer}</p>}
    </section>
  );
}

export function IconTile({
  icon,
  tone = "bg-gold-tint text-gold",
}: {
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center rounded-tile", tone)}>
      <Icon icon={icon} className="size-[1.4rem]" />
    </span>
  );
}

type RowProps = {
  icon?: LucideIcon;
  tone?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  href?: string;
  strike?: boolean;
};

/** A 64px row. A link, a button, or static, with an optional chevron. */
export function ListRow({
  icon,
  tone,
  title,
  subtitle,
  trailing,
  onClick,
  href,
  strike,
}: RowProps) {
  const inner = (
    <>
      {icon && <IconTile icon={icon} tone={tone} />}
      <span className="min-w-0 flex-1 text-left">
        <span className={cn("block font-semibold", strike && "line-through")}>{title}</span>
        {subtitle && <span className="block text-[0.8125rem] text-ink-2">{subtitle}</span>}
      </span>
      {trailing && <span className="max-w-[40%] shrink-0 text-right">{trailing}</span>}
      {(onClick || href) && <Icon icon={ChevronRight} className="text-ink-2" />}
    </>
  );
  const cls = "flex min-h-16 w-full items-center gap-3 py-2";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(cls, "press")}>
          {inner}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cn(cls, "press")}>
          {inner}
        </button>
      ) : (
        <div className={cls}>{inner}</div>
      )}
    </li>
  );
}

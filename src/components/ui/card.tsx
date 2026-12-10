import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./icon";

/** A section of the page, separated from its neighbours by a hairline rather than a box. */
export function Card({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col border-t border-line pt-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {title && <h2 className="text-[1rem] font-semibold tracking-[-0.01em]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** 2px line with a flat 8% area tint and a dot on the last point. */
function Sparkline({ data, className }: { data: number[]; className?: string }) {
  const w = 120;
  const h = 36;
  const max = Math.max(1, ...data);
  const step = data.length > 1 ? w / (data.length - 1) : w;
  const pts = data.map((v, i) => [i * step, h - 4 - (v / max) * (h - 12)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = pts.at(-1);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden className={cn("overflow-visible", className)}>
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill="var(--gold)" fillOpacity={0.08} />
      <path
        d={line}
        fill="none"
        stroke="var(--gold)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {last && <circle cx={last[0]} cy={last[1]} r={3} fill="var(--gold)" />}
    </svg>
  );
}

/** Compact KPI: icon, number and a caption. */
export function Stat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note?: string;
  icon?: LucideIcon;
}) {
  return (
    <div
      data-stat={label}
      className="flex flex-col border-t border-line pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5"
    >
      <div className="flex items-center gap-2.5">
        {icon && (
          <span className="grid size-9 shrink-0 place-items-center rounded-tile bg-s2 text-gold">
            <Icon icon={icon} />
          </span>
        )}
        <p className="text-[0.8125rem] font-medium tracking-[0.01em] text-ink-2">{label}</p>
      </div>
      <p data-stat-value className="num mt-3 text-[1.875rem] leading-none">
        {value}
      </p>
      {note && <p className="mt-1 text-[0.8125rem] text-ink-3">{note}</p>}
    </div>
  );
}

/** Hero number card. A single sparkline sits to the right of the figure, never behind it. */
export function Hero({
  label,
  value,
  unit,
  delta,
  spark,
}: {
  label: string;
  value: string;
  unit?: string;
  delta?: ReactNode;
  spark?: number[];
}) {
  return (
    <section
      data-stat={label}
      className="card relative flex h-full min-h-36 flex-col justify-between overflow-hidden rounded-card p-5"
    >
      <p className="relative text-[0.8125rem] font-medium tracking-[0.01em] text-ink-2">{label}</p>
      <div className="relative mt-4">
        <p data-stat-value className="hero-num">
          {value}
          {unit && (
            <span className="ml-2 text-[1.125rem] font-medium tracking-normal text-gold">
              {unit}
            </span>
          )}
        </p>
        {delta && <div className="mt-1 text-[0.8125rem] text-ink-2">{delta}</div>}
      </div>
      {spark && (
        <Sparkline
          data={spark}
          className="pointer-events-none absolute right-5 bottom-5 hidden h-14 w-[28%] opacity-60 sm:block"
        />
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";

export type Bar = { label: string; value: number; urgent?: boolean };

const STEPS = 4;

/**
 * Bars with direct gridline labels (13px), rounded 6px tops, urgent days in rose with a hatch so
 * colour is not the only cue, a dashed marker on the first bar, a hover tooltip and a table view.
 */
export function BarChart({
  title,
  data,
  unit,
  marker = "Today",
  markerAt = 0,
  height = 220,
}: {
  title: string;
  data: Bar[];
  unit: string;
  marker?: string;
  /** Index of the bar the dashed marker sits on; null for none. */
  markerAt?: number | null;
  height?: number;
}) {
  const [table, setTable] = useState(false);
  const [shown, setShown] = useState(false);
  // Bars rise from the baseline on first paint with data. Transform only, and skipped under Reduce motion.
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const top = Math.max(STEPS, Math.ceil(Math.max(1, ...data.map((d) => d.value)) / STEPS) * STEPS);
  return (
    <figure>
      <div
        role="img"
        aria-label={`${title}. Use View as table for the numbers.`}
        className="flex gap-2"
      >
        <div
          className="flex flex-col justify-between pb-7 text-right text-[0.8125rem] text-ink-2 tabular-nums"
          style={{ height: height + 28 }}
        >
          {Array.from({ length: STEPS + 1 }, (_, i) => (
            <span key={i}>{top - (top / STEPS) * i}</span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height: height + 28 }}>
          {Array.from({ length: STEPS + 1 }, (_, i) => (
            <div
              key={i}
              aria-hidden
              className="absolute inset-x-0 border-t border-line"
              style={{ top: `${(i / STEPS) * (height / (height + 28)) * 100}%` }}
            />
          ))}
          <div className="absolute inset-x-0 top-0 flex items-end gap-1.5" style={{ height }}>
            {data.map((d, i) => (
              <div key={d.label} className="group relative flex h-full flex-1 items-end">
                {i === markerAt && (
                  <div
                    aria-hidden
                    className="absolute inset-y-0 left-1/2 border-l border-dashed border-line-strong"
                  />
                )}
                <div
                  // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the tooltip is reachable by keyboard
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.label}: ${d.value} ${unit}`}
                  className={cn(
                    "peer relative z-10 mx-auto w-full max-w-14 origin-bottom rounded-t-[6px] outline-offset-2 transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]",
                    shown ? "scale-y-100" : "scale-y-0",
                    d.urgent ? "bg-rose" : "bg-gold",
                    d.urgent &&
                      "bg-[repeating-linear-gradient(135deg,transparent_0_4px,rgb(10_10_11/0.35)_4px_6px)]",
                    d.value === 0 && "opacity-0",
                  )}
                  style={{ height: `${(d.value / top) * 100}%` }}
                />
                <span className="glass pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 rounded-chip px-3 py-1 text-[0.8125rem] font-semibold whitespace-nowrap hidden group-hover:block peer-focus-visible:block">
                  {d.label} · {d.value} {unit}
                </span>
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex gap-1.5 text-[0.8125rem] text-ink-2">
            {data.map((d, i) => (
              <span
                key={d.label}
                className="min-w-0 flex-1 overflow-hidden text-center whitespace-nowrap tabular-nums max-sm:even:invisible sm:truncate"
              >
                <span className="max-sm:hidden">{i === markerAt ? marker : d.label}</span>
                <span className="sm:hidden">{i === markerAt ? "Now" : d.label.split(" ")[0]}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setTable((t) => !t)}
        aria-expanded={table}
        className="press mt-3 inline-flex min-h-10 items-center rounded-chip bg-s2 px-4 text-[0.8125rem] font-semibold hover:bg-s3"
      >
        {table ? "Hide table" : "View as table"}
      </button>
      {table && (
        <table className="mt-2 w-full text-left text-[0.875rem]">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-medium text-ink-2">
                Day
              </th>
              <th scope="col" className="py-1 font-medium text-ink-2">
                {unit}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">
                  {d.label}
                </th>
                <td className="py-1 tabular-nums">{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

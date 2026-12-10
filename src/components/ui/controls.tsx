"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** Segmented control: a card-2 track with a thumb that slides on a spring. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const i = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative grid min-h-12 rounded-chip bg-s2 p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-chip bg-s3 transition-transform duration-300 ease-[var(--ease-sheet)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${i * 100}%)`,
        }}
      />
      {options.map((o) => (
        // biome-ignore lint/a11y/useSemanticElements: a custom segmented control built on buttons
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className="relative z-10 min-h-10 rounded-chip px-2 font-semibold"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 51 by 31 gold toggle. */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[31px] w-[51px] shrink-0 rounded-chip border border-line-strong transition-colors duration-300",
        checked ? "border-gold bg-gold" : "bg-s3",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-[2px] left-[2px] size-[25px] rounded-chip bg-s1 shadow transition-transform duration-300 ease-[var(--ease-release)]",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

/** A settings row with a title, optional note and a trailing control. */
export function SettingRow({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {note && <span className="block text-[0.8125rem] text-ink-2">{note}</span>}
      </span>
      {children}
    </li>
  );
}

/** Stepped slider. The thumb turns to glass while pressed. */
export function StepSlider({
  steps,
  index,
  onChange,
  label,
  format,
}: {
  steps: number;
  index: number;
  onChange: (i: number) => void;
  label: string;
  format: (i: number) => string;
}) {
  return (
    <input
      type="range"
      min={0}
      max={steps - 1}
      step={1}
      value={index}
      aria-label={label}
      aria-valuetext={format(index)}
      onChange={(e) => onChange(Number(e.target.value))}
      className="slider h-12 w-full"
    />
  );
}

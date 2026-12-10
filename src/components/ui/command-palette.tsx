"use client";

import type { LucideIcon } from "lucide-react";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { IconTile } from "./list";

export type Command = {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  hint?: string;
  run: () => void;
};

/** Spotlight-style palette: centred glass panel, arrow keys to move, Enter to run. */
export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const shown = commands.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setQ("");
      setIndex(0);
      el.showModal();
    }
    if (!open && el.open) el.close();
  }, [open]);
  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };
  const groups = [...new Set(shown.map((c) => c.group))];
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click is a mouse convenience; Escape closes natively
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Search and commands"
      className="glass m-auto mt-[12vh] w-[min(40rem,calc(100vw-1.5rem))] rounded-palette p-3 backdrop:bg-black/30"
    >
      <div className="flex min-h-14 items-center gap-3 rounded-chip bg-s2 px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-gold">
        <Search aria-hidden className="size-5 shrink-0 text-ink" strokeWidth={1.75} />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={shown[index] ? `cmd-${shown[index].id}` : undefined}
          aria-label="Type a command"
          placeholder="Search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((i) => Math.min(shown.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") run(shown[index]);
          }}
          className="min-h-14 w-full bg-transparent text-[1.0625rem] outline-none focus-visible:outline-none"
        />
      </div>
      <div
        id="palette-list"
        role="listbox"
        aria-label="Results"
        className="mt-2 max-h-[55dvh] overflow-y-auto"
      >
        {shown.length === 0 && <p className="px-3 py-4 text-ink">Nothing matches.</p>}
        {groups.map((g) => (
          <div key={g} role="presentation">
            <p className="px-3 pt-3 pb-1 text-[0.8125rem] font-medium text-ink-2">{g}</p>
            {shown
              .filter((c) => c.group === g)
              .map((c) => (
                <div
                  key={c.id}
                  id={`cmd-${c.id}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={shown[index]?.id === c.id}
                  onClick={() => run(c)}
                  onKeyDown={(e) => e.key === "Enter" && run(c)}
                  onMouseMove={() => setIndex(shown.indexOf(c))}
                  className={cn(
                    "flex min-h-14 cursor-pointer items-center gap-3 rounded-card px-3",
                    shown[index]?.id === c.id && "bg-s3",
                  )}
                >
                  <IconTile icon={c.icon} />
                  <span className="flex-1 font-semibold">{c.label}</span>
                  {c.hint && <kbd className="font-mono text-[0.8125rem] text-ink-2">{c.hint}</kbd>}
                </div>
              ))}
          </div>
        ))}
      </div>
    </dialog>
  );
}

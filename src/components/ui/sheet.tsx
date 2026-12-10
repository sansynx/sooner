"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Drawer } from "vaul";
import { cn } from "@/components/ui/cn";
import { GlassButton, IconButton } from "./button";

const MEDIUM = 0.75;

/**
 * Bottom sheet: inset from the edges, 36px radius, grabber, a visible Close button.
 * With `detents` it rests at medium height and can be pulled to large.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  detents = false,
  side = "bottom",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  detents?: boolean;
  /** "right" opens a panel on the right edge, for detail views on wide screens. */
  side?: "bottom" | "right";
}) {
  const [snap, setSnap] = useState<number | string | null>(MEDIUM);
  useEffect(() => {
    if (open) setSnap(MEDIUM);
  }, [open]);
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(o) => !o && onClose()}
      shouldScaleBackground={side === "bottom"}
      direction={side}
      {...(detents && side === "bottom"
        ? { snapPoints: [MEDIUM, 1], activeSnapPoint: snap, setActiveSnapPoint: setSnap }
        : {})}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Drawer.Content
          aria-describedby={undefined}
          className={cn(
            "glass fixed z-50 flex flex-col rounded-sheet outline-none",
            side === "right"
              ? "inset-y-2 right-2 w-[min(28rem,calc(100vw-1rem))]"
              : cn(
                  "inset-x-2 bottom-2 mx-auto max-w-[40rem]",
                  detents ? "h-[calc(100dvh-1rem)]" : "max-h-[90dvh]",
                ),
          )}
        >
          {side === "bottom" && (
            <div
              aria-hidden
              className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-chip bg-line-strong"
            />
          )}
          <div className="flex items-start justify-between gap-3 px-5 pt-3">
            <Drawer.Title className="text-[1.25rem] leading-tight font-semibold">
              {title}
            </Drawer.Title>
            <IconButton icon={X} label="Close" tone="raised" onClick={onClose} />
          </div>
          <div
            data-vaul-no-drag
            className="overflow-y-auto overscroll-y-contain px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
          >
            {open && children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

type AlertAction = { label: string; onClick: () => void; tone?: "primary" | "plain" };

/** Centred glass alert with stacked full-width buttons. */
export function Alert({
  open,
  title,
  message,
  actions,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  actions: AlertAction[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="alert-title"
      className="glass m-auto w-[min(21rem,calc(100vw-2rem))] rounded-palette p-5 backdrop:bg-black/60"
    >
      <h2 id="alert-title" className="text-center text-[1.125rem] font-bold">
        {title}
      </h2>
      <p className="mt-1 text-center">{message}</p>
      <div className="mt-4 flex flex-col gap-2">
        {actions.map((a) => (
          <GlassButton
            key={a.label}
            variant={a.tone === "primary" ? "primary" : "plain"}
            className="w-full"
            onClick={a.onClick}
          >
            {a.label}
          </GlassButton>
        ))}
        <GlassButton variant="text" className="w-full" onClick={onClose}>
          Cancel
        </GlassButton>
      </div>
    </dialog>
  );
}

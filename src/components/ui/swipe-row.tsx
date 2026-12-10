"use client";

import { type ReactNode, useRef, useState } from "react";

const LEFT_W = 11; // rem revealed on the right edge when swiping left
const RIGHT_W = 6; // rem revealed on the left edge when swiping right

/**
 * A list row that slides sideways to reveal actions. Every action must also exist elsewhere
 * (the item sheet), so the hidden buttons are inert while closed.
 */
export function SwipeRow({
  children,
  onLeft,
  onRight,
}: {
  children: ReactNode;
  /** Revealed by swiping left. */
  onLeft?: ReactNode;
  /** Revealed by swiping right. */
  onRight?: ReactNode;
}) {
  const [x, setX] = useState(0); // rem
  const [drag, setDrag] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const moved = useRef(false);
  const rem = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const min = onLeft ? -LEFT_W : 0;
  const max = onRight ? RIGHT_W : 0;
  return (
    <div className="relative overflow-hidden">
      {onRight && (
        <div
          inert={x <= 0}
          className="absolute inset-y-0 left-0 flex items-stretch gap-2 p-2"
          style={{ width: `${RIGHT_W}rem` }}
        >
          {onRight}
        </div>
      )}
      {onLeft && (
        <div
          inert={x >= 0}
          className="absolute inset-y-0 right-0 flex items-stretch gap-2 p-2"
          style={{ width: `${LEFT_W}rem` }}
        >
          {onLeft}
        </div>
      )}
      <div
        className="relative bg-s1 touch-pan-y"
        style={{
          transform: `translateX(${x}rem)`,
          transition: drag ? "none" : "transform 300ms var(--ease-sheet)",
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          start.current = { x: e.clientX, y: e.clientY, base: x };
          moved.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const dx = e.clientX - s.x;
          if (!drag) {
            if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
            setDrag(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          moved.current = true;
          setX(Math.min(max, Math.max(min, s.base + dx / rem())));
        }}
        onPointerUp={() => {
          start.current = null;
          if (!drag) return;
          setDrag(false);
          setX(x < min / 2 ? min : x > max / 2 ? max : 0);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrag(false);
          setX(0);
        }}
        onClickCapture={(e) => {
          if (moved.current || x !== 0) {
            e.preventDefault();
            e.stopPropagation();
            moved.current = false;
            setX(0);
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

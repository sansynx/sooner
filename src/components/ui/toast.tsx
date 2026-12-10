"use client";

import { Check, X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { GlassButton, IconButton } from "./button";
import { Icon } from "./icon";

type Toast = { id: number; message: string; undo?: () => void };
type Notify = (message: string, undo?: () => void) => void;

const ToastContext = createContext<Notify>(() => undefined);
export const useToast = () => useContext(ToastContext);

const EXIT_MS = 220;

/**
 * Notifications slide in, wait (longer when there is an Undo), pause while hovered or focused,
 * and slide out. Newest on top, at most three, a repeat of the same message replaces the old one.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const notify = useCallback<Notify>((message, undo) => {
    next.current += 1;
    const id = next.current;
    setToasts((t) => [...t.filter((x) => x.message !== message).slice(-2), { id, message, undo }]);
  }, []);
  const remove = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-50 flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end print:hidden"
      >
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDone={remove} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const left = useRef(toast.undo ? 9000 : 5000);
  const dismiss = useCallback(() => {
    setLeaving(true);
    setTimeout(() => onDone(toast.id), EXIT_MS);
  }, [onDone, toast.id]);

  useEffect(() => {
    if (paused || leaving) return;
    const started = Date.now();
    const timer = setTimeout(dismiss, left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(1500, left.current - (Date.now() - started));
    };
  }, [paused, leaving, dismiss]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus only pause the timer
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`glass pointer-events-auto flex max-w-md items-center gap-3 rounded-chip py-1.5 pr-1.5 pl-4 ${leaving ? "toast-out" : "toast-in"}`}
    >
      <Icon icon={Check} className="size-4 shrink-0 text-gold" />
      <span className="min-w-0 flex-1 text-[0.9375rem]">{toast.message}</span>
      {toast.undo && (
        <GlassButton
          variant="text"
          size="sm"
          onClick={() => {
            toast.undo?.();
            dismiss();
          }}
        >
          Undo
        </GlassButton>
      )}
      <IconButton icon={X} label="Dismiss" onClick={dismiss} className="size-9" />
    </div>
  );
}

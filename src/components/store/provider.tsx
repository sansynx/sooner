"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { StoreState } from "@/lib/engine/state";
import { refreshAction } from "@/server/actions";

export type ConsoleUser = { name: string; email: string; role: "owner" | "manager" | "staff" };

type Ctx = {
  state: StoreState;
  user: ConsoleUser;
  /** Replaces the view with the state a server action returned. The database is the only source of truth. */
  commit: (next: StoreState) => void;
};

const StoreContext = createContext<Ctx | null>(null);

export function useStore(): Ctx {
  const c = useContext(StoreContext);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}

/**
 * Store data is loaded on the server from the database as the signed-in user and handed in as
 * `initial`. Nothing is kept in this browser: it is refreshed when the tab regains focus.
 */
export function StoreProvider({
  initial,
  user,
  children,
}: {
  initial: StoreState;
  user: ConsoleUser;
  children: ReactNode;
}) {
  const [state, setState] = useState(initial);
  const busy = useRef(false);

  const commit = useCallback((next: StoreState) => setState(next), []);

  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || busy.current) return;
      busy.current = true;
      try {
        setState((await refreshAction()).state);
      } catch {
        // Offline or signed out: keep what is on screen; the next action reports the problem.
      } finally {
        busy.current = false;
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return <StoreContext.Provider value={{ state, user, commit }}>{children}</StoreContext.Provider>;
}

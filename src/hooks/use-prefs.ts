"use client";

import { useCallback, useEffect, useState } from "react";
import { applyPrefs, DEFAULT_PREFS, PREFS_KEY, type Prefs, parsePrefs } from "@/lib/prefs";

/** Reads and writes comfort settings; the pre-paint script already applied them once. */
export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void, () => void] {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    setPrefs(parsePrefs(localStorage.getItem(PREFS_KEY)));
  }, []);

  const commit = useCallback((next: Prefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Storage may be blocked; the settings still apply for this visit.
    }
    applyPrefs(document.documentElement, next);
  }, []);

  const update = useCallback(
    (patch: Partial<Prefs>) => commit({ ...prefs, ...patch }),
    [commit, prefs],
  );
  const reset = useCallback(() => commit(DEFAULT_PREFS), [commit]);
  return [prefs, update, reset];
}

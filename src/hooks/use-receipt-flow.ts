"use client";

import { useCallback, useEffect, useState } from "react";
import { BasketError } from "@/lib/basket";
import { todayIn } from "@/lib/dates";
import {
  extractPayload,
  makeSamplePreview,
  type Preview,
  previewPayload,
} from "@/lib/receipt-import";
import { saveBasketPart } from "@/lib/shopper-db";

const localToday = (): string => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

export function useReceiptFlow(onSaved: (message: string) => void) {
  const [today, setToday] = useState<string>();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => setToday(localToday()), []);

  const load = useCallback(async (text: string) => {
    setError(null);
    try {
      setPreview(await previewPayload(extractPayload(text)));
      return true;
    } catch (e) {
      setError(
        e instanceof BasketError
          ? e.message
          : "We could not read this receipt. Try scanning the QR code again.",
      );
      return false;
    }
  }, []);

  const loadSample = useCallback(async () => {
    setError(null);
    setPreview(await makeSamplePreview(localToday()));
  }, []);

  const save = useCallback(async () => {
    if (!preview) return false;
    setSaving(true);
    try {
      const { basket } = preview.decoded;
      const res = await saveBasketPart(
        basket,
        preview.payload,
        preview.trust,
        preview.storeName,
        new Date(),
      );
      navigator.storage?.persist?.().catch(() => undefined);
      onSaved(
        res.duplicate
          ? "You already saved this receipt. Nothing changed."
          : `Saved ${res.added} ${res.added === 1 ? "item" : "items"} to your pantry.`,
      );
      setPreview(null);
      return true;
    } catch {
      setError(
        "We could not save to this phone. Your browser may be blocking storage. Try turning off private browsing.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }, [preview, onSaved]);

  return {
    today,
    preview,
    error,
    saving,
    load,
    loadSample,
    save,
    clear: () => setPreview(null),
    clearError: () => setError(null),
  };
}

"use client";

import { useState } from "react";
import { GlassButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

export function PasteDialog({
  open,
  onClose,
  onSubmit,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
  error: string | null;
}) {
  const [text, setText] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="Paste receipt link">
      <label htmlFor="paste" className="mb-2 block font-semibold">
        Receipt link
      </label>
      <textarea
        id="paste"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="https://… #…"
        className="w-full rounded-field bg-s2 p-4 focus:outline-2 focus:outline-gold font-mono text-[0.875rem]"
      />
      {error && (
        <p role="alert" className="mt-3 text-gold">
          {error}
        </p>
      )}
      <GlassButton
        variant="primary"
        className="mt-4 w-full"
        disabled={!text.trim()}
        onClick={() => onSubmit(text)}
      >
        Read this receipt
      </GlassButton>
    </Sheet>
  );
}

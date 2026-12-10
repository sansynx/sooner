"use client";

import { useEffect, useRef, useState } from "react";
import { GlassButton } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

/** Camera QR scan. The decoder is loaded only when this dialog opens. */
export function ScanDialog({
  open,
  onClose,
  onFound,
  onPaste,
}: {
  open: boolean;
  onClose: () => void;
  onFound: (text: string) => void;
  onPaste: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stop = false;
    let stream: MediaStream | undefined;
    setProblem(null);
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        const el = video.current;
        if (!el || stop) return;
        el.srcObject = stream;
        await el.play();
        const { default: jsQR } = await import("jsqr");
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const tick = () => {
          if (stop || !ctx) return;
          if (el.videoWidth > 0) {
            canvas.width = el.videoWidth;
            canvas.height = el.videoHeight;
            ctx.drawImage(el, 0, 0);
            const code = jsQR(
              ctx.getImageData(0, 0, canvas.width, canvas.height).data,
              canvas.width,
              canvas.height,
            );
            if (code?.data) {
              stop = true;
              onFound(code.data);
              return;
            }
          }
          setTimeout(tick, 150);
        };
        tick();
      } catch {
        setProblem(
          "We could not use the camera. You can allow camera access in your browser settings, or paste the receipt link instead.",
        );
      }
    })();
    return () => {
      stop = true;
      for (const t of stream?.getTracks() ?? []) t.stop();
    };
  }, [open, onFound]);

  return (
    <Sheet open={open} onClose={onClose} title="Scan your receipt">
      {problem ? (
        <div>
          <p role="alert" className="mb-4">
            {problem}
          </p>
          <GlassButton variant="primary" className="w-full" onClick={onPaste}>
            Paste receipt link instead
          </GlassButton>
        </div>
      ) : (
        <>
          <p className="mb-3">Hold the QR code on your receipt inside the picture.</p>
          <video
            ref={video}
            muted
            playsInline
            aria-label="Camera view"
            className="aspect-square w-full rounded-card bg-s2 object-cover"
          />
          <GlassButton className="mt-4 w-full" onClick={onPaste}>
            Paste a link instead
          </GlassButton>
        </>
      )}
    </Sheet>
  );
}

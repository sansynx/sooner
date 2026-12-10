import { writeFileSync } from "node:fs";
import { encode } from "uqr";

/** One-frame video (y4m) of the QR code, for Chromium's fake camera. */
export function writeQrVideo(link: string, path: string) {
  const m = encode(link, { ecc: "L", border: 0 }).data as boolean[][];
  const W = 640;
  const H = 480;
  const scale = Math.floor(Math.min(W, H - 40) / (m.length + 8));
  const total = (m.length + 8) * scale;
  const ox = Math.floor((W - total) / 2);
  const oy = Math.floor((H - total) / 2);
  const y = new Uint8Array(W * H).fill(235);
  for (const [r, row] of m.entries())
    for (const [c, on] of row.entries()) {
      if (!on) continue;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++)
          y[(oy + (r + 4) * scale + dy) * W + ox + (c + 4) * scale + dx] = 16;
    }
  const chroma = new Uint8Array((W / 2) * (H / 2)).fill(128);
  const header = Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), y, chroma, chroma]);
  writeFileSync(path, Buffer.concat([header, ...Array.from({ length: 30 }, () => frame)]));
}

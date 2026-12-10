import { ImageResponse } from "next/og";
import { RingMark } from "./icon-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#0A0A0B" }}>
      <RingMark size={180} />
    </div>,
    size,
  );
}

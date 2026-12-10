import { ImageResponse } from "next/og";
import { RingMark } from "./icon-art";

export const alt = "Sooner: sell it sooner, use it sooner";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: "#0A0A0B",
        color: "#F4F1EA",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <RingMark size={112} />
        <div style={{ fontSize: 96, fontWeight: 600, letterSpacing: -3 }}>Sooner</div>
      </div>
      <div style={{ fontSize: 56, marginTop: 40, letterSpacing: -1.5 }}>
        Sell it sooner. Use it sooner.
      </div>
      <div style={{ fontSize: 30, marginTop: 24, color: "#B4AEA3" }}>
        Expiry tracking for grocers. Receipt reminders that never leave the shopper's phone.
      </div>
    </div>,
    size,
  );
}

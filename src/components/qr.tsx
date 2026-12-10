import { encode } from "uqr";

/** QR code as a plain SVG path built from the module matrix; no HTML injection. */
export function Qr({ text, label }: { text: string; label: string }) {
  const rows = encode(text, { ecc: "M", border: 1 }).data;
  const size = rows.length;
  const path = rows
    .flatMap((row: boolean[], y: number) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="h-auto w-full"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

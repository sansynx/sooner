/** The countdown-ring mark as an SVG element for next/og images. Literal colours: image routes cannot read CSS tokens. */
export function RingMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <title>Sooner</title>
      <rect width="32" height="32" rx="9" fill="#131315" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="none" stroke="#3a3a3a" />
      <circle cx="16" cy="16" r="8.5" fill="none" stroke="#3b362d" strokeWidth="3" />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        stroke="#DDC594"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="40.06 53.41"
        transform="rotate(-90 16 16)"
      />
      <circle cx="7.5" cy="16" r="2.6" fill="#DDC594" />
    </svg>
  );
}

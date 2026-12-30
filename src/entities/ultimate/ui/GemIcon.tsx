export function GemIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      <path d="M7 4h10l4 6-9 10L3 10l4-6Z" />
      <path d="M3 10h18M12 20 8.5 10 11 4M12 20l3.5-10L13 4" />
    </svg>
  );
}

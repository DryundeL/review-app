import type { LibraryStatus } from "@/entities/library";

const PATHS: Record<LibraryStatus | "none", string> = {
  none: "M12 5v14M5 12h14",
  planned: "M7 4h10v16l-5-4-5 4z",
  in_progress: "M8 5.5v13l10.5-6.5z",
  completed: "m5 12.5 4.5 4.5L19 7.5",
  dropped: "M7 7l10 10M17 7 7 17",
};

/** `null` — произведения ещё нет в библиотеке. */
export function StatusIcon({ status }: { status: LibraryStatus | null }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        d={PATHS[status ?? "none"]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

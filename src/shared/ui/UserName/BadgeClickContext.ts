import { createContext, type ReactNode } from "react";

export type BadgeOwner = { badge: string; name: ReactNode };

/** Explains a pressed badge. Without a provider badges are plain pictures. */
export const BadgeClickContext = createContext<((owner: BadgeOwner) => void) | null>(
  null,
);

import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

type InputProps = ComponentProps<"input">;

export function Input({ className, ...props }: InputProps) {
  return <input className={cn("ui-input", className)} {...props} />;
}

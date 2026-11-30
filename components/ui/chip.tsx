import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Filtro a pillola piccolo; quello attivo è pieno */
export function Chip({
  active,
  className,
  ...props
}: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "h-8 rounded-full px-3.5 text-xs font-semibold transition-colors",
        active ? "bg-neon-pink text-black" : "bg-white text-black hover:bg-white/85",
        className,
      )}
      {...props}
    />
  );
}

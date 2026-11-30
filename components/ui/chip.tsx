import type { ComponentProps } from "react";
import NextLink from "next/link";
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

/** Variante link (filtri e schede che cambiano URL) */
export function ChipLink({
  active,
  className,
  ...props
}: ComponentProps<typeof NextLink> & { active?: boolean }) {
  return (
    <NextLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-8 items-center rounded-full px-3.5 text-xs font-semibold transition-colors",
        active ? "bg-neon-pink text-black" : "bg-white text-black hover:bg-white/85",
        className,
      )}
      {...props}
    />
  );
}

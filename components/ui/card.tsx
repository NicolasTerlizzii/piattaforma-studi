import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { NEON_BG, type NeonColor } from "@/lib/colors";

export type CardTone = NeonColor | "dark" | "outline";

type CardProps = ComponentProps<"div"> & { tone?: CardTone };

/** Scheda arrotondata: neon (testo nero), scura o solo bordo */
export function Card({ tone = "dark", className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] p-5",
        tone === "dark" && "bg-surface text-ink",
        tone === "outline" && "border border-line text-ink",
        tone !== "dark" && tone !== "outline" && [NEON_BG[tone], "text-black"],
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-xl font-bold leading-tight tracking-tight", className)} {...props} />;
}

export function CardText({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-sm opacity-75", className)} {...props} />;
}

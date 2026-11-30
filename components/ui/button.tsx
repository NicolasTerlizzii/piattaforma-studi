import type { ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type Variant = "primary" | "outline" | "ghost" | "dark";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-white text-black hover:bg-white/90",
  outline: "border border-line text-ink hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
  dark: "bg-black text-white hover:bg-black/80",
};

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 h-12 text-sm font-bold transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon-yellow [&_svg]:shrink-0";

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(BASE, VARIANTS[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(BASE, VARIANTS[variant], className)} {...props} />;
}

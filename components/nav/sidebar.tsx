"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Settings } from "lucide-react";
import { cn } from "@/lib/cn";
import { Star } from "@/components/ui/star";
import { NAV_ITEMS, isActive } from "./nav-items";

/** Barra laterale (desktop ≥ 1024px) con le stesse pillole della barra mobile */
export function Sidebar() {
  const pathname = usePathname();
  const items = [...NAV_ITEMS, { href: "/statistiche", label: "Statistiche", icon: BarChart3 }, { href: "/impostazioni", label: "Impostazioni", icon: Settings }];
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line px-5 py-8 lg:flex">
      <Link href="/" className="mb-10 flex items-center gap-3 px-2">
        <Star className="size-9 text-neon-pink" />
        <span className="text-lg font-extrabold leading-none tracking-tight">
          Piattaforma
          <br />
          Studi
        </span>
      </Link>
      <nav aria-label="Navigazione principale">
        <ul className="space-y-1.5">
          {items.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-colors",
                    active ? "bg-white text-black" : "text-white/75 hover:bg-surface-2 hover:text-white",
                  )}
                >
                  <Icon className="size-[18px]" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

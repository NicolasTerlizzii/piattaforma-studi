"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { Star } from "@/components/ui/star";
import { NAV_ITEMS, isActive } from "./nav-items";

/** Barra in basso (mobile): la voce attiva diventa una pillola bianca con etichetta */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigazione principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-black/90 backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-full transition-all",
                  active ? "bg-white px-3.5 text-black" : "w-9 justify-center text-white/80 hover:text-white",
                )}
              >
                <Icon className="size-[18px]" strokeWidth={2} />
                {active && <span className="text-xs font-bold">{label}</span>}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            aria-label="Apri l'assistente"
            onClick={() => window.dispatchEvent(new Event("apri-assistente"))}
            className="grid size-9 place-items-center rounded-full bg-neon-pink text-black"
          >
            <Star className="size-5" points={8} inner={0.18} />
          </button>
        </li>
      </ul>
    </nav>
  );
}

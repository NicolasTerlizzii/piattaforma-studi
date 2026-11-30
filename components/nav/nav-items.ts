import { CalendarDays, GraduationCap, Home, Landmark, Layers, Timer, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/esami", label: "Esami", icon: GraduationCap },
  { href: "/flashcard", label: "Carte", icon: Layers },
  { href: "/pianificatore", label: "Piano", icon: CalendarDays },
  { href: "/timer", label: "Timer", icon: Timer },
  { href: "/amministrazione", label: "Scadenze", icon: Landmark },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

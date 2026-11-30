export const NEON_COLORS = ["yellow", "pink", "green", "blue"] as const;
export type NeonColor = (typeof NEON_COLORS)[number];

export const NEON_LABEL: Record<NeonColor, string> = {
  yellow: "Giallo",
  pink: "Rosa",
  green: "Verde",
  blue: "Blu",
};

/** Classi Tailwind per lo sfondo pieno di una scheda neon */
export const NEON_BG: Record<NeonColor, string> = {
  yellow: "bg-neon-yellow",
  pink: "bg-neon-pink",
  green: "bg-neon-green",
  blue: "bg-neon-blue",
};

export function isNeonColor(value: string): value is NeonColor {
  return (NEON_COLORS as readonly string[]).includes(value);
}

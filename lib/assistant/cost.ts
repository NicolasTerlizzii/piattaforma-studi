import { PRICES } from "./config";

export type Usage = { input_tokens: number; output_tokens: number; cache_read_tokens: number; cache_write_tokens: number };

/** Costo stimato in dollari */
export function usageCost(u: Usage): number {
  return (
    (u.input_tokens * PRICES.input + u.output_tokens * PRICES.output + u.cache_read_tokens * PRICES.cacheRead + u.cache_write_tokens * PRICES.cacheWrite) /
    1_000_000
  );
}

export function totalCost(rows: Usage[]): number {
  return rows.reduce((a, r) => a + usageCost(r), 0);
}

/** 0.01234 → "0,012 $"; sotto un millesimo → "< 0,001 $" */
export function formatDollars(n: number): string {
  if (n > 0 && n < 0.001) return "< 0,001 $";
  const digits = n < 1 ? 3 : 2;
  return `${n.toFixed(digits).replace(".", ",")} $`;
}

/** Data di oggi (YYYY-MM-DD) nel fuso dell'utente, non in UTC */
export function todayInZone(timeZone: string, now: Date = new Date()): string {
  // en-CA formatta come YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Giorni interi tra due date ISO (b − a); positivo se b è dopo a */
export function daysBetween(a: string, b: string): number {
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

/** "2026-12-03" → "3 dic" */
export function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "UTC" }).format(d).replace(".", "");
}

/** Testo relativo: "oggi", "domani", "tra 5 giorni", "2 giorni fa" */
export function relativeDays(days: number): string {
  if (days === 0) return "oggi";
  if (days === 1) return "domani";
  if (days === -1) return "ieri";
  return days > 0 ? `tra ${days} giorni` : `${-days} giorni fa`;
}

/** Istante ISO di N giorni fa (per filtri come "ultimi 7 giorni") */
export function isoDaysAgo(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

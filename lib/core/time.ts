/**
 * Converte una durata scritta a mano in secondi.
 * Accetta: "1:32:10", "32:10", "1h 30m", "1h30", "90m", "45 min", "90" (minuti).
 * Restituisce null se il testo non è una durata valida.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(",", ".");
  if (!s) return null;

  const colon = /^(\d{1,3}):([0-5]?\d)(?::([0-5]?\d))?$/.exec(s);
  if (colon) {
    const [, a, b, c] = colon;
    const sec = c !== undefined ? +a * 3600 + +b * 60 + +c : +a * 60 + +b;
    return sec > 0 ? sec : null;
  }

  const hm = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|ore?)?)?\s*(?:(\d+)\s*(?:m|min|minuti|minutes)?)?$/.exec(s);
  if (hm && (hm[1] !== undefined || hm[2] !== undefined)) {
    const hours = hm[1] ? parseFloat(hm[1]) : 0;
    const mins = hm[2] ? parseInt(hm[2], 10) : 0;
    const sec = Math.round(hours * 3600 + mins * 60);
    return sec > 0 ? sec : null;
  }
  return null;
}

/** 5520 → "1h 32m"; 2700 → "45m"; 30 → "1m" */
export function formatDuration(totalSec: number): string {
  const totalMin = Math.max(0, Math.round(totalSec / 60));
  if (totalSec > 0 && totalMin === 0) return "1m";
  return formatMinutes(totalMin);
}

/** 90 → "1h 30m"; 120 → "2h"; 45 → "45m"; 0 → "0m" */
export function formatMinutes(totalMin: number): string {
  const m = Math.max(0, Math.round(totalMin));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

/** 5520 → "1:32:00" (formato orologio, per il timer e le lezioni) */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

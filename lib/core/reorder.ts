/** Sposta l'elemento in posizione `from` alla posizione `to` (nuovo array) */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const [item] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, item);
  return out;
}

/**
 * Posizione d'arrivo di una riga trascinata di `dy` pixel:
 * quante altre righe hanno il centro sopra il centro della riga trascinata.
 */
export function dropIndex(tops: readonly number[], heights: readonly number[], from: number, dy: number): number {
  const center = tops[from] + heights[from] / 2 + dy;
  let before = 0;
  tops.forEach((top, i) => {
    if (i !== from && center > top + heights[i] / 2) before++;
  });
  return before;
}

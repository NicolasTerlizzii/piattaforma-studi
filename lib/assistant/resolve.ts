/** Ricerca di un esame dal nome scritto dall'utente ("eco politica", "marketing", "2981") */

const STOP = new Set(["di", "e", "del", "della", "delle", "dei", "degli", "la", "il", "lo", "le", "i", "gli", "per", "nel", "nella", "ed", "l", "d", "esame", "corso"]);

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function words(s: string): string[] {
  return normalize(s)
    .split(" ")
    .filter((w) => w && !STOP.has(w));
}

type Named = { id: string; name: string; code?: string | null };

/** Punteggio 0–1: quanta parte delle parole cercate compare (anche come prefisso) nel nome */
function score(query: string[], exam: Named): number {
  const target = words(exam.name);
  if (!query.length || !target.length) return 0;
  let hit = 0;
  for (const q of query) {
    if (target.some((t) => t === q)) hit += 1;
    else if (q.length >= 3 && target.some((t) => t.startsWith(q) || q.startsWith(t))) hit += 0.8;
    else if (q.length >= 3 && normalize(exam.name).includes(q)) hit += 0.5;
  }
  return hit / query.length;
}

export type ResolveResult<T extends Named> = { exam: T } | { candidates: T[] } | { none: true };

export function resolveExam<T extends Named>(query: string, exams: T[]): ResolveResult<T> {
  const q = query.trim();
  if (!q) return { none: true };
  const byId = exams.find((e) => e.id === q || (e.code && e.code === q));
  if (byId) return { exam: byId };
  const exact = exams.find((e) => normalize(e.name) === normalize(q));
  if (exact) return { exam: exact };

  const qw = words(q);
  const scored = exams.map((e) => ({ e, s: score(qw, e) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s);
  if (!scored.length) return { none: true };
  const best = scored[0].s;
  const top = scored.filter((x) => x.s >= best - 0.05);
  if (top.length === 1) return { exam: top[0].e };
  // a parità, preferisce il nome più corto (es. "Economia aziendale" vs "Economia aziendale II")
  return { candidates: top.map((x) => x.e).slice(0, 5) };
}

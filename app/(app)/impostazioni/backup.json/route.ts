import { requireUser } from "@/lib/auth";

const TABLES = [
  "profiles",
  "availability",
  "availability_exceptions",
  "exams",
  "lessons",
  "exam_sessions",
  "tasks",
  "plans",
  "plan_items",
  "study_sessions",
  "deadlines",
  "flashcards",
  "flashcard_reviews",
] as const;

/** Copia di tutti i dati dell'utente (la RLS restituisce solo i suoi) */
export async function GET() {
  const { supabase } = await requireUser();
  const entries = await Promise.all(
    TABLES.map(async (t) => {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from(t).select("*").range(from, from + 999);
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return [t, rows] as const;
    }),
  );
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), ...Object.fromEntries(entries) }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="piattaforma-studi-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

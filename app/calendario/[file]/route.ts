import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildCalendar, type IcsDeadline, type IcsEvent, type IcsPlanItem, type IcsReminder, type IcsSession } from "@/lib/core/ics";

/**
 * Calendario in abbonamento (Apple/Google Calendar): /calendario/<token>.ics
 * Nessun login: il token segreto identifica l'utente e la funzione calendar_feed restituisce solo i suoi dati.
 */
const TOKEN_FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.ics$/i;

type Feed = { timezone: string; plan: IcsPlanItem[]; sessions: IcsSession[]; deadlines: IcsDeadline[]; events?: IcsEvent[]; reminder?: IcsReminder };

const notFound = () => new Response("Calendario non trovato", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_: Request, { params }: RouteContext<"/calendario/[file]">) {
  const { file } = await params;
  const match = TOKEN_FILE.exec(file);
  if (!match) return notFound();

  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("calendar_feed", { p_token: match[1].toLowerCase() });
  if (error) {
    console.error("Feed calendario non riuscito", error.message);
    return new Response("Errore temporaneo", { status: 503, headers: { "Retry-After": "600" } });
  }
  if (!data) return notFound();

  const feed = data as unknown as Feed;
  const body = buildCalendar({
    name: "Piattaforma Studi",
    timeZone: feed.timezone,
    now: new Date(),
    plan: feed.plan,
    sessions: feed.sessions,
    deadlines: feed.deadlines.map((d) => ({ ...d, amount: d.amount === null ? null : Number(d.amount) })),
    events: feed.events ?? [],
    reminder: feed.reminder ?? null,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="piattaforma-studi.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}

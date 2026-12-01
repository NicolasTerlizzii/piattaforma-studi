import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { buildCalendar } from "@/lib/core/ics";
import { addDays } from "@/lib/core/planner";

/** Download a mano del calendario (copia ferma). Per l'aggiornamento automatico c'è /calendario/<token>.ics */
export async function GET() {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);

  const [itemsRes, sessionsRes, deadlinesRes] = await Promise.all([
    supabase
      .from("plan_items")
      .select("date, kind, minutes, position, lessons(title), tasks(title), plans(exams(name))")
      .gte("date", addDays(today, -14))
      .order("date")
      .order("position"),
    supabase.from("exam_sessions").select("id, date, start_time, location, exams(name)").gte("date", addDays(today, -30)).is("outcome", null),
    supabase.from("deadlines").select("id, title, due_date, amount, note").is("completed_on", null),
  ]);

  const body = buildCalendar({
    name: "Piattaforma Studi",
    timeZone: profile.timezone,
    now: new Date(),
    plan: (itemsRes.data ?? []).map((i) => ({
      date: i.date,
      kind: i.kind,
      minutes: i.minutes,
      title: i.lessons?.title ?? i.tasks?.title ?? null,
      exam: i.plans?.exams?.name ?? "",
    })),
    sessions: (sessionsRes.data ?? []).map((s) => ({ id: s.id, date: s.date, start_time: s.start_time, location: s.location, exam: s.exams?.name ?? "" })),
    deadlines: (deadlinesRes.data ?? []).map((d) => ({ ...d, amount: d.amount === null ? null : Number(d.amount) })),
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="piano-di-studio.ics"',
      "Cache-Control": "no-store",
    },
  });
}

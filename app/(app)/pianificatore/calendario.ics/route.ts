import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { buildCalendar } from "@/lib/core/ics";
import { addDays } from "@/lib/core/planner";

/** Download a mano del calendario (copia ferma). Per l'aggiornamento automatico c'è /calendario/<token>.ics */
export async function GET() {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);

  const [itemsRes, sessionsRes, deadlinesRes, eventsRes, plansRes] = await Promise.all([
    supabase
      .from("plan_items")
      .select("date, kind, minutes, position, start_time, lessons(title), tasks(title), plans(exams(name))")
      .gte("date", addDays(today, -14))
      .order("date")
      .order("position"),
    supabase.from("exam_sessions").select("id, exam_id, date, start_time, location, is_target, exams(name)").gte("date", addDays(today, -30)).is("outcome", null),
    supabase.from("deadlines").select("id, title, due_date, amount, note").is("completed_on", null),
    supabase.from("calendar_events").select("id, kind, title, date, start_time, end_time, note, alarm_minutes, exams(name)").gte("date", addDays(today, -30)),
    supabase.from("plans").select("exam_id").eq("active", true),
  ]);
  const inPlan = new Set((plansRes.data ?? []).map((p) => p.exam_id));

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
      position: i.position,
      start_time: i.start_time,
    })),
    sessions: (sessionsRes.data ?? []).map((s) => ({
      id: s.id,
      date: s.date,
      start_time: s.start_time,
      location: s.location,
      exam: s.exams?.name ?? "",
      is_target: s.is_target,
      in_plan: inPlan.has(s.exam_id),
    })),
    deadlines: (deadlinesRes.data ?? []).map((d) => ({ ...d, amount: d.amount === null ? null : Number(d.amount) })),
    events: (eventsRes.data ?? []).map((e) => ({ ...e, exam: e.exams?.name ?? null })),
    reminder: { enabled: profile.exam_reminder_enabled, time: profile.exam_reminder_time, text: profile.exam_reminder_text },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="piano-di-studio.ics"',
      "Cache-Control": "no-store",
    },
  });
}

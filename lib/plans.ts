import "server-only";
import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { buildUnits, capacityFor, planSchedule, startTimeFor, type Feasibility, type Pace, type PlanExam } from "@/lib/core/planner";

export type PlanInfo = {
  planId: string;
  examId: string;
  examName: string;
  color: string;
  examDate: string | null;
  sessionLocation: string | null;
  sessionTime: string | null;
  /** appello successivo, da proporre se il tempo non basta */
  nextDate: string | null;
  reviewDays: number;
  sharePct: number | null;
  pace: Pace;
  feasibility: Feasibility | null;
};

/** Segna i piani da ricalcolare (dopo modifiche a lezioni, disponibilità, appelli…) */
export async function invalidatePlans() {
  const { supabase, userId } = await requireUser();
  await supabase.from("plans").update({ last_recalculated_on: null }).eq("user_id", userId).eq("active", true);
}

/**
 * Calcola il piano di tutti gli esami attivi. Se è un giorno nuovo, o qualcosa è cambiato,
 * salva il risultato (le attività già completate restano). Restituisce le info per la pagina.
 */
export async function syncPlans(force = false): Promise<{ plans: PlanInfo[]; recalculated: boolean }> {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);

  const [plansRes, availRes, excRes] = await Promise.all([
    supabase
      .from("plans")
      .select("id, exam_id, target_session_id, review_days, share_pct, pace_mode, pace_value, last_recalculated_on, exams(name, color, speed, coefficient, status)")
      .eq("active", true),
    supabase.from("availability").select("weekday, minutes, start_time"),
    supabase.from("availability_exceptions").select("date, minutes, start_time").gte("date", today),
  ]);
  const plans = plansRes.data ?? [];
  if (!plans.length) return { plans: [], recalculated: false };

  const examIds = plans.map((p) => p.exam_id);
  // rinvii: quelli passati o di lezioni/attività già fatte non servono più
  await supabase.from("plan_pins").delete().lt("pinned_on", today);
  const [sessionsRes, lessonsRes, tasksRes, doneTodayRes, pinsRes] = await Promise.all([
    supabase
      .from("exam_sessions")
      .select("id, exam_id, date, is_target, location, start_time")
      .in("exam_id", examIds)
      .is("outcome", null)
      .gt("date", today)
      .order("date"),
    supabase.from("lessons").select("id, exam_id, duration_sec, progress_sec, completed_at, position").in("exam_id", examIds).order("position"),
    supabase.from("tasks").select("id, exam_id, duration_min, completed_at, position").in("exam_id", examIds).order("position"),
    supabase.from("plan_items").select("plan_id, minutes, kind").eq("date", today).not("completed_at", "is", null),
    supabase.from("plan_pins").select("lesson_id, task_id, pinned_on"),
  ]);
  const pinByLesson = new Map((pinsRes.data ?? []).filter((p) => p.lesson_id).map((p) => [p.lesson_id!, p.pinned_on]));
  const pinByTask = new Map((pinsRes.data ?? []).filter((p) => p.task_id).map((p) => [p.task_id!, p.pinned_on]));
  const sessions = sessionsRes.data ?? [];
  const lessons = lessonsRes.data ?? [];
  const tasks = tasksRes.data ?? [];

  const weekly = Array.from({ length: 7 }, (_, i) => availRes.data?.find((a) => a.weekday === i)?.minutes ?? 0);
  const capacity = capacityFor(weekly, new Map((excRes.data ?? []).map((e) => [e.date, e.minutes])));
  const startTime = startTimeFor(
    Array.from({ length: 7 }, (_, i) => availRes.data?.find((a) => a.weekday === i)?.start_time ?? "15:00"),
    new Map((excRes.data ?? []).filter((e) => e.start_time).map((e) => [e.date, e.start_time!])),
  );
  const usedToday = (doneTodayRes.data ?? []).reduce((a, i) => a + i.minutes, 0);
  const doneToday = new Map<string, { minutes: number; count: number }>();
  for (const i of doneTodayRes.data ?? []) {
    const d = doneToday.get(i.plan_id) ?? { minutes: 0, count: 0 };
    d.minutes += i.minutes;
    if (i.kind !== "ripasso") d.count += 1;
    doneToday.set(i.plan_id, d);
  }

  const infos: PlanInfo[] = [];
  const inputs: PlanExam[] = [];
  for (const p of plans) {
    const exam = p.exams;
    if (!exam) continue;
    const own = sessions.filter((s) => s.exam_id === p.exam_id);
    const session =
      own.find((s) => s.id === p.target_session_id) ?? own.find((s) => s.is_target) ?? (exam.status === "sostenuto" ? undefined : own[0]);
    const nextDate = session ? (own.find((s) => s.date > session.date)?.date ?? null) : null;
    infos.push({
      planId: p.id,
      examId: p.exam_id,
      examName: exam.name,
      color: exam.color,
      examDate: session?.date ?? null,
      sessionLocation: session?.location ?? null,
      sessionTime: session?.start_time?.slice(0, 5) ?? null,
      nextDate,
      reviewDays: p.review_days,
      sharePct: p.share_pct,
      pace: toPace(p.pace_mode, p.pace_value),
      feasibility: null,
    });
    if (!session || exam.status === "sostenuto") continue;
    inputs.push({
      planId: p.id,
      examId: p.exam_id,
      examDate: session.date,
      reviewDays: p.review_days,
      sharePct: p.share_pct,
      pace: toPace(p.pace_mode, p.pace_value),
      units: buildUnits(
        lessons.filter((l) => l.exam_id === p.exam_id),
        tasks.filter((t) => t.exam_id === p.exam_id),
        Number(exam.speed),
        Number(exam.coefficient),
        profile.default_lesson_minutes,
      ).map((u) => ({ ...u, notBefore: (u.kind === "lezione" ? pinByLesson.get(u.lessonId) : pinByTask.get(u.taskId)) ?? undefined })),
    });
  }

  const { items, feasibility } = planSchedule({ today, capacity, startTime, usedToday, doneToday, exams: inputs });
  for (const info of infos) info.feasibility = feasibility.find((f) => f.planId === info.planId) ?? null;

  const stale = force || plans.some((p) => p.last_recalculated_on !== today);
  if (stale) {
    // Le attività non completate (passate e future) vengono sostituite dal nuovo calcolo
    await supabase.from("plan_items").delete().is("completed_at", null);
    for (let i = 0; i < items.length; i += 500) {
      await supabase.from("plan_items").insert(
        items.slice(i, i + 500).map((it) => ({
          plan_id: it.planId,
          date: it.date,
          kind: it.kind,
          lesson_id: it.lessonId,
          task_id: it.taskId,
          minutes: it.minutes,
          start_sec: it.startSec,
          end_sec: it.endSec,
          position: it.position,
          start_time: it.startTime,
        })),
      );
    }
    await supabase.from("plans").update({ last_recalculated_on: today }).eq("active", true);
  }
  return { plans: infos, recalculated: stale };
}

/** Ritmo salvato nel database → ritmo del pianificatore */
export function toPace(mode: string, value: number | null): Pace {
  if (mode === "lezioni" && value) return { mode: "lezioni", count: value };
  if (mode === "ore" && value) return { mode: "ore", minutes: value };
  return { mode: "auto" };
}

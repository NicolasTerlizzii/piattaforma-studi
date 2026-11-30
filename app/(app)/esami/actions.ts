"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  parseExamForm,
  parseLessonForm,
  parseOutcomeForm,
  parseProgress,
  parseSessionForm,
  parseTaskForm,
} from "@/lib/core/exam-form";
import { parseLessonList } from "@/lib/core/lessons";

export type FormState = { error?: string; ok?: string } | undefined;

const GENERIC = "Qualcosa è andato storto. Riprova.";

function refresh(examId?: string) {
  revalidatePath("/esami");
  revalidatePath("/");
  if (examId) revalidatePath(`/esami/${examId}`);
}

/** Porta l'esame "in corso" alla prima attività di studio */
async function markStarted(examId: string) {
  const { supabase } = await requireUser();
  await supabase.from("exams").update({ status: "in_corso" }).eq("id", examId).eq("status", "da_iniziare");
}

// ───────────── Esame ─────────────

export async function createExam(_: FormState, f: FormData): Promise<FormState> {
  const parsed = parseExamForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.value;
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("exams")
    .insert({ ...v, honors: false })
    .select("id")
    .single();
  if (error || !data) return { error: GENERIC };
  refresh();
  redirect(`/esami/${data.id}`);
}

export async function updateExam(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseExamForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.value;
  const { supabase } = await requireUser();
  const patch = v.kind === "idoneita" ? { ...v, grade: null, honors: false } : v;
  const { error } = await supabase.from("exams").update(patch).eq("id", examId);
  if (error) return { error: GENERIC };
  refresh(examId);
  redirect(`/esami/${examId}`);
}

export async function deleteExam(examId: string) {
  const { supabase } = await requireUser();
  await supabase.from("exams").delete().eq("id", examId);
  refresh();
  redirect("/esami");
}

// ───────────── Lezioni ─────────────

async function nextPosition(table: "lessons" | "tasks", examId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from(table).select("position").eq("exam_id", examId).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? -1) + 1;
}

export async function addLesson(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseLessonForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const { supabase } = await requireUser();
  const position = await nextPosition("lessons", examId);
  const { error } = await supabase
    .from("lessons")
    .insert({ exam_id: examId, title: parsed.value.title, duration_sec: parsed.value.durationSec, position });
  if (error) return { error: GENERIC };
  refresh(examId);
  return { ok: "Lezione aggiunta." };
}

export async function addLessonsBulk(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const { lessons, errors } = parseLessonList(String(f.get("list") ?? ""));
  if (errors.length) return { error: `Riga ${errors[0].line}: ${errors[0].reason.toLowerCase()}.` };
  if (!lessons.length) return { error: "Incolla almeno una lezione." };
  if (lessons.length > 300) return { error: "Massimo 300 lezioni alla volta." };
  const { supabase } = await requireUser();
  const start = await nextPosition("lessons", examId);
  const { error } = await supabase
    .from("lessons")
    .insert(lessons.map((l, i) => ({ exam_id: examId, title: l.title, duration_sec: l.durationSec, position: start + i })));
  if (error) return { error: GENERIC };
  refresh(examId);
  return { ok: `${lessons.length} lezioni aggiunte.` };
}

export async function setLessonCompleted(examId: string, lessonId: string, completed: boolean) {
  const { supabase } = await requireUser();
  await supabase
    .from("lessons")
    .update(completed ? { completed_at: new Date().toISOString() } : { completed_at: null })
    .eq("id", lessonId);
  if (completed) await markStarted(examId);
  refresh(examId);
}

export async function setLessonProgress(examId: string, lessonId: string, _: FormState, f: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const { data: lesson } = await supabase.from("lessons").select("duration_sec").eq("id", lessonId).single();
  if (!lesson) return { error: GENERIC };
  const sec = parseProgress(String(f.get("progress") ?? ""), lesson.duration_sec);
  if (sec === null) return { error: "Scrivi il minuto (es. 40 o 0:40:00)." };
  const done = sec >= lesson.duration_sec;
  const { error } = await supabase
    .from("lessons")
    .update({ progress_sec: sec, completed_at: done ? new Date().toISOString() : null })
    .eq("id", lessonId);
  if (error) return { error: GENERIC };
  if (sec > 0) await markStarted(examId);
  refresh(examId);
  return { ok: done ? "Lezione completata." : "Minuto salvato." };
}

export async function deleteLesson(examId: string, lessonId: string) {
  const { supabase } = await requireUser();
  await supabase.from("lessons").delete().eq("id", lessonId);
  refresh(examId);
}

// ───────────── Appelli ─────────────

export async function addSession(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseSessionForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const { supabase } = await requireUser();
  if (parsed.value.isTarget) await supabase.from("exam_sessions").update({ is_target: false }).eq("exam_id", examId).eq("is_target", true);
  const { error } = await supabase.from("exam_sessions").insert({
    exam_id: examId,
    date: parsed.value.date,
    registration_deadline: parsed.value.registrationDeadline,
    is_target: parsed.value.isTarget,
    location: parsed.value.location,
    start_time: parsed.value.startTime,
  });
  if (error) return { error: GENERIC };
  refresh(examId);
  return { ok: "Appello aggiunto." };
}

export async function setTargetSession(examId: string, sessionId: string) {
  const { supabase } = await requireUser();
  await supabase.from("exam_sessions").update({ is_target: false }).eq("exam_id", examId).eq("is_target", true);
  await supabase.from("exam_sessions").update({ is_target: true }).eq("id", sessionId);
  refresh(examId);
}

export async function deleteSession(examId: string, sessionId: string) {
  const { supabase } = await requireUser();
  await supabase.from("exam_sessions").delete().eq("id", sessionId);
  refresh(examId);
}

// ───────────── Attività extra ─────────────

export async function addTask(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseTaskForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const { supabase } = await requireUser();
  const position = await nextPosition("tasks", examId);
  const { error } = await supabase
    .from("tasks")
    .insert({ exam_id: examId, title: parsed.value.title, duration_min: parsed.value.durationMin, position });
  if (error) return { error: GENERIC };
  refresh(examId);
  return { ok: "Attività aggiunta." };
}

export async function setTaskCompleted(examId: string, taskId: string, completed: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("tasks").update({ completed_at: completed ? new Date().toISOString() : null }).eq("id", taskId);
  if (completed) await markStarted(examId);
  refresh(examId);
}

export async function deleteTask(examId: string, taskId: string) {
  const { supabase } = await requireUser();
  await supabase.from("tasks").delete().eq("id", taskId);
  refresh(examId);
}

// ───────────── Esito ─────────────

export async function recordOutcome(examId: string, kind: "esame" | "idoneita", _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseOutcomeForm(f, kind);
  if (!parsed.ok) return { error: parsed.error };
  const v = parsed.value;
  const { supabase } = await requireUser();

  // Registra l'esito sull'appello di quella data, se esiste
  await supabase
    .from("exam_sessions")
    .update({ outcome: v.passed ? "superato" : "non_superato", is_target: false })
    .eq("exam_id", examId)
    .eq("date", v.date);

  const { error } = await supabase
    .from("exams")
    .update(
      v.passed
        ? { status: "superato", grade: v.grade, honors: v.honors, passed_on: v.date }
        : { status: "in_corso", grade: null, honors: false, passed_on: null },
    )
    .eq("id", examId);
  if (error) return { error: GENERIC };
  if (v.passed) await supabase.from("plans").update({ active: false }).eq("exam_id", examId).eq("active", true);
  refresh(examId);
  return { ok: v.passed ? "Complimenti! Esito registrato." : "Esito registrato. Scegli il prossimo appello come obiettivo." };
}

export async function undoOutcome(examId: string) {
  const { supabase } = await requireUser();
  await supabase.from("exams").update({ status: "in_corso", grade: null, honors: false, passed_on: null }).eq("id", examId);
  refresh(examId);
}

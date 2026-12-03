"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { invalidatePlans } from "@/lib/plans";

export type SaveSessionInput = {
  mode: "pomodoro" | "libero";
  examId: string | null;
  lessonId: string | null;
  planItemId: string | null;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  pomodoros: number;
  /** cosa fare della lezione collegata */
  lesson: { type: "completed" } | { type: "progress"; sec: number } | null;
};

const UUID = /^[0-9a-f-]{36}$/i;

export async function saveStudySession(input: SaveSessionInput): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const examId = input.examId && UUID.test(input.examId) ? input.examId : null;
  const lessonId = input.lessonId && UUID.test(input.lessonId) ? input.lessonId : null;
  const duration = Math.max(0, Math.min(Math.round(input.durationSec), 86_400));
  const started = new Date(input.startedAt);
  const ended = new Date(Math.max(input.endedAt, input.startedAt));
  if (Number.isNaN(started.getTime()) || Number.isNaN(ended.getTime())) return { error: "Orari non validi." };

  if (duration >= 30) {
    const { error } = await supabase.from("study_sessions").insert({
      exam_id: examId,
      lesson_id: lessonId,
      mode: input.mode === "libero" ? "libero" : "pomodoro",
      started_at: started.toISOString(),
      ended_at: ended.toISOString(),
      duration_sec: duration,
      pomodoros: Math.max(0, Math.min(input.pomodoros, 100)),
    });
    if (error) return { error: "Non sono riuscito a salvare la sessione." };
  }

  if (lessonId && input.lesson) {
    if (input.lesson.type === "completed") {
      await supabase.from("lessons").update({ completed_at: new Date().toISOString() }).eq("id", lessonId);
    } else {
      const { data: l } = await supabase.from("lessons").select("duration_sec").eq("id", lessonId).single();
      const sec = Math.max(0, Math.round(input.lesson.sec));
      if (l?.duration_sec && sec >= l.duration_sec) {
        await supabase.from("lessons").update({ completed_at: new Date().toISOString(), progress_sec: l.duration_sec }).eq("id", lessonId);
      } else if (l?.duration_sec) {
        await supabase.from("lessons").update({ progress_sec: sec }).eq("id", lessonId);
      }
    }
  }
  if (examId) await supabase.from("exams").update({ status: "in_preparazione" }).eq("id", examId).eq("status", "da_preparare");
  if (input.planItemId && UUID.test(input.planItemId) && input.lesson?.type !== "progress") {
    await supabase.from("plan_items").update({ completed_at: new Date().toISOString() }).eq("id", input.planItemId);
  }
  if (input.lesson) await invalidatePlans();

  revalidatePath("/timer");
  revalidatePath("/");
  revalidatePath("/pianificatore");
  revalidatePath("/statistiche");
  if (examId) revalidatePath(`/esami/${examId}`);
  return {};
}

"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { invalidatePlans, syncPlans } from "@/lib/plans";
import { saveCards } from "@/app/(app)/flashcard/actions";
import { postponeTo } from "@/app/(app)/pianificatore/actions";
import { proposalSummary, type Proposal } from "./proposals";
import { parsePace } from "@/lib/core/planner";

const UUID = /^[0-9a-f-]{36}$/i;

function refresh(examId: string) {
  for (const p of ["/", "/esami", `/esami/${examId}`, "/pianificatore", "/flashcard", `/flashcard/${examId}`]) revalidatePath(p);
}

/**
 * Esegue un'azione proposta dall'assistente dopo la conferma dell'utente.
 * La proposta arriva dal browser: si ricontrolla tutto (gli id devono appartenere all'utente e all'esame).
 */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function confirmAssistantProposal(p: Proposal): Promise<{ ok?: string; error?: string }> {
  const { supabase } = await requireUser();
  if (!p || typeof p !== "object") return { error: "Proposta non valida." };
  const done = () => ({ ok: `Fatto: ${proposalSummary(p).charAt(0).toLowerCase()}${proposalSummary(p).slice(1)}.` });

  // Azioni che non riguardano un singolo esame
  if (p.kind === "giorno_libero") {
    const minutes = Math.round(Number(p.minutes));
    if (!ISO.test(p.date) || !Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return { error: "Dati non validi." };
    if (p.startTime && !TIME.test(p.startTime)) return { error: "Orario non valido." };
    const { userId } = await requireUser();
    const { error } = await supabase
      .from("availability_exceptions")
      .upsert({ user_id: userId, date: p.date, minutes, start_time: p.startTime, note: "Dall'assistente" }, { onConflict: "user_id,date" });
    if (error) return { error: "Non sono riuscito a salvare." };
    await syncPlans(true);
    for (const path of ["/", "/pianificatore", "/impostazioni"]) revalidatePath(path);
    return done();
  }
  if (p.kind === "evento") {
    if (!ISO.test(p.date) || !p.title?.trim() || p.title.length > 200) return { error: "Evento non valido." };
    if ((p.startTime && !TIME.test(p.startTime)) || (p.endTime && (!TIME.test(p.endTime) || !p.startTime || p.endTime <= p.startTime)))
      return { error: "Orario non valido." };
    const alarm = p.alarmMinutes === null ? null : Math.round(Number(p.alarmMinutes));
    if (alarm !== null && (!Number.isFinite(alarm) || alarm < 0 || alarm > 20160)) return { error: "Avviso non valido." };
    const examId = p.examId && UUID.test(p.examId) ? p.examId : null;
    const { error } = await supabase.from("calendar_events").insert({
      kind: ["studio", "promemoria", "impegno"].includes(p.eventKind) ? p.eventKind : "promemoria",
      title: p.title.trim(),
      date: p.date,
      start_time: p.startTime,
      end_time: p.endTime,
      alarm_minutes: alarm,
      note: p.note?.slice(0, 1000) || null,
      exam_id: examId,
      created_by: "assistente",
    });
    if (error) return { error: "Non sono riuscito a creare l'evento." };
    for (const path of ["/", "/pianificatore"]) revalidatePath(path);
    return done();
  }
  if (p.kind === "in_calendario") {
    const on = Boolean(p.on);
    if (p.target === "giorno") {
      if (!ISO.test(p.date)) return { error: "Data non valida." };
      const { userId } = await requireUser();
      const { error } = on
        ? await supabase.from("calendar_plan_days").upsert({ user_id: userId, date: p.date })
        : await supabase.from("calendar_plan_days").delete().eq("date", p.date);
      if (error) return { error: "Non sono riuscito a salvare." };
    } else {
      if (!p.refId || !UUID.test(p.refId)) return { error: "Elemento non valido." };
      const table = p.target === "appello" ? "exam_sessions" : "deadlines";
      const { error } = await supabase.from(table).update({ in_calendar: on }).eq("id", p.refId);
      if (error) return { error: "Non sono riuscito a salvare." };
    }
    for (const path of ["/", "/pianificatore", "/amministrazione", "/esami"]) revalidatePath(path);
    return done();
  }
  if (p.kind === "elimina_evento") {
    if (!UUID.test(p.eventId)) return { error: "Evento non valido." };
    const { error } = await supabase.from("calendar_events").delete().eq("id", p.eventId);
    if (error) return { error: "Non sono riuscito a eliminarlo." };
    for (const path of ["/", "/pianificatore"]) revalidatePath(path);
    return done();
  }

  if (!UUID.test(p.examId)) return { error: "Proposta non valida." };
  const { data: exam } = await supabase.from("exams").select("id, status").eq("id", p.examId).maybeSingle();
  if (!exam) return { error: "Esame non trovato." };
  const now = new Date().toISOString();

  const ownLessons = async (ids: string[]) => {
    const valid = ids.filter((id) => UUID.test(id)).slice(0, 200);
    const { data } = await supabase.from("lessons").select("id, duration_sec").eq("exam_id", p.examId).in("id", valid);
    return data ?? [];
  };

  switch (p.kind) {
    case "segna_lezioni": {
      const lessons = await ownLessons(p.lessons.map((l) => l.id));
      if (!lessons.length) return { error: "Lezioni non trovate." };
      if (p.mode === "vista") {
        const { error } = await supabase.from("lessons").update({ completed_at: now }).in("id", lessons.map((l) => l.id));
        if (error) return { error: "Non sono riuscito a salvare." };
      } else {
        const l = lessons[0];
        const sec = Math.max(0, Math.round(Number(p.progressSec)));
        if (!l.duration_sec || !Number.isFinite(sec)) return { error: "Minuto non valido." };
        const done = sec >= l.duration_sec;
        const { error } = await supabase
          .from("lessons")
          .update({ progress_sec: Math.min(sec, l.duration_sec), ...(done ? { completed_at: now } : {}) })
          .eq("id", l.id);
        if (error) return { error: "Non sono riuscito a salvare." };
      }
      await supabase.from("exams").update({ status: "in_preparazione" }).eq("id", p.examId).eq("status", "da_preparare");
      break;
    }
    case "durate": {
      const lessons = await ownLessons(p.items.map((i) => i.id));
      const byId = new Map(p.items.map((i) => [i.id, Math.round(Number(i.durationSec))]));
      for (const l of lessons) {
        const sec = byId.get(l.id);
        if (!sec || sec < 1 || sec > 86400) continue;
        const { data: cur } = await supabase.from("lessons").select("progress_sec").eq("id", l.id).single();
        await supabase
          .from("lessons")
          .update({ duration_sec: sec, progress_sec: Math.min(cur?.progress_sec ?? 0, sec) })
          .eq("id", l.id);
      }
      break;
    }
    case "appello_obiettivo": {
      if (!UUID.test(p.sessionId)) return { error: "Appello non valido." };
      const { data: s } = await supabase.from("exam_sessions").select("id").eq("id", p.sessionId).eq("exam_id", p.examId).maybeSingle();
      if (!s) return { error: "Appello non trovato." };
      await supabase.from("exam_sessions").update({ is_target: false }).eq("exam_id", p.examId).eq("is_target", true);
      const { error } = await supabase.from("exam_sessions").update({ is_target: true }).eq("id", s.id);
      if (error) return { error: "Non sono riuscito a salvare." };
      break;
    }
    case "aggiungi_piano": {
      const { error } = await supabase.from("plans").insert({ exam_id: p.examId });
      if (error) return { error: error.code === "23505" ? "L'esame è già nel piano." : "Non sono riuscito ad aggiungerlo al piano." };
      await syncPlans(true);
      break;
    }
    case "flashcard": {
      const res = await saveCards(p.examId, p.lessonId && UUID.test(p.lessonId) ? p.lessonId : null, "ai", Array.isArray(p.cards) ? p.cards : []);
      if (res.error) return { error: res.error };
      break;
    }
    case "sposta": {
      if (p.lessonId) {
        const own = await ownLessons([p.lessonId]);
        if (!own.length) return { error: "Lezione non trovata." };
      } else if (!p.taskId || !UUID.test(p.taskId)) return { error: "Attività non valida." };
      const res = await postponeTo({ lessonId: p.lessonId, taskId: p.taskId }, p.date);
      if (res.error) return { error: res.error };
      refresh(p.examId);
      return done();
    }
    case "ritmo": {
      const checked = parsePace(p.paceMode, p.paceValue);
      if (!checked.ok) return { error: checked.error };
      if (!UUID.test(p.planId)) return { error: "Piano non valido." };
      const { error } = await supabase
        .from("plans")
        .update({ pace_mode: checked.pace_mode, pace_value: checked.pace_value, ...(checked.pace_mode !== "auto" ? { share_pct: null } : {}) })
        .eq("id", p.planId)
        .eq("exam_id", p.examId);
      if (error) return { error: "Non sono riuscito a salvare." };
      await syncPlans(true);
      refresh(p.examId);
      return done();
    }
    case "appello": {
      if (!ISO.test(p.date)) return { error: "Data non valida." };
      if (p.startTime && !TIME.test(p.startTime)) return { error: "Orario non valido." };
      const { data: existing } = await supabase.from("exam_sessions").select("id").eq("exam_id", p.examId).eq("date", p.date).maybeSingle();
      if (existing) return { error: "Questo appello c'è già." };
      const { error } = await supabase
        .from("exam_sessions")
        .insert({ exam_id: p.examId, date: p.date, start_time: p.startTime, location: p.location?.slice(0, 120) || null });
      if (error) return { error: "Non sono riuscito ad aggiungere l'appello." };
      break;
    }
    default:
      return { error: "Azione non riconosciuta." };
  }

  await invalidatePlans();
  refresh(p.examId);
  return done();
}

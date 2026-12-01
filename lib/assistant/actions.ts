"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { invalidatePlans, syncPlans } from "@/lib/plans";
import { saveCards } from "@/app/(app)/flashcard/actions";
import { proposalSummary, type Proposal } from "./proposals";

const UUID = /^[0-9a-f-]{36}$/i;

function refresh(examId: string) {
  for (const p of ["/", "/esami", `/esami/${examId}`, "/pianificatore", "/flashcard", `/flashcard/${examId}`]) revalidatePath(p);
}

/**
 * Esegue un'azione proposta dall'assistente dopo la conferma dell'utente.
 * La proposta arriva dal browser: si ricontrolla tutto (gli id devono appartenere all'utente e all'esame).
 */
export async function confirmAssistantProposal(p: Proposal): Promise<{ ok?: string; error?: string }> {
  const { supabase } = await requireUser();
  if (!p || !UUID.test(p.examId)) return { error: "Proposta non valida." };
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
      await supabase.from("exams").update({ status: "in_corso" }).eq("id", p.examId).eq("status", "da_iniziare");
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
    default:
      return { error: "Azione non riconosciuta." };
  }

  await invalidatePlans();
  refresh(p.examId);
  return { ok: `Fatto: ${proposalSummary(p).charAt(0).toLowerCase()}${proposalSummary(p).slice(1)}.` };
}

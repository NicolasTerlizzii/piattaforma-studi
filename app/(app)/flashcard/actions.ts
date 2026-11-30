"use server";

import { revalidatePath } from "next/cache";
import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { schedule, type Rating } from "@/lib/core/srs";
import { aiConfigured, generateCardsFromNotes, MAX_CARDS, MAX_NOTES_CHARS, MIN_CARDS } from "@/lib/flashcard-ai";

export type FormState = { error?: string; ok?: string } | undefined;
export type CardInput = { front: string; back: string };

const MAX_LEN = 4000;
const UUID = /^[0-9a-f-]{36}$/i;

function refresh(examId?: string) {
  revalidatePath("/flashcard");
  revalidatePath("/statistiche");
  if (examId) {
    revalidatePath(`/flashcard/${examId}`);
    revalidatePath(`/esami/${examId}`);
  }
}

/** Accetta solo immagini caricate nella cartella delle flashcard dell'utente */
function imagePath(value: FormDataEntryValue | null, userId: string): string | null | false {
  const v = String(value ?? "").trim();
  if (!v) return null;
  if (!v.startsWith(`${userId}/flashcard/`) || v.includes("..") || v.length > 500) return false;
  return v;
}

function lessonId(value: FormDataEntryValue | null): string | null {
  const v = String(value ?? "");
  return UUID.test(v) ? v : null;
}

function parseCard(f: FormData, userId: string) {
  const front = String(f.get("front") ?? "").trim();
  const back = String(f.get("back") ?? "").trim();
  const frontImage = imagePath(f.get("front_image"), userId);
  const backImage = imagePath(f.get("back_image"), userId);
  if (!front && !frontImage) return { error: "Scrivi la domanda (o allega un'immagine)." } as const;
  if (!back && !backImage) return { error: "Scrivi la risposta (o allega un'immagine)." } as const;
  if (front.length > MAX_LEN || back.length > MAX_LEN) return { error: "Testo troppo lungo (max 4000 caratteri)." } as const;
  if (frontImage === false || backImage === false) return { error: "Immagine non valida." } as const;
  return {
    value: {
      // il database richiede un testo: con la sola immagine si usa un segnaposto
      front: front || "(immagine)",
      back: back || "(immagine)",
      front_image: frontImage,
      back_image: backImage,
      lesson_id: lessonId(f.get("lesson_id")),
    },
  } as const;
}

export async function createCard(examId: string, _: FormState, f: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const parsed = parseCard(f, userId);
  if ("error" in parsed) return { error: parsed.error };
  const { error } = await supabase.from("flashcards").insert({ ...parsed.value, exam_id: examId, source: "manuale" });
  if (error) return { error: "Non sono riuscito a salvare la carta." };
  refresh(examId);
  return { ok: "Carta aggiunta." };
}

export async function updateCard(cardId: string, examId: string, _: FormState, f: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser();
  const parsed = parseCard(f, userId);
  if ("error" in parsed) return { error: parsed.error };
  const { data: old } = await supabase.from("flashcards").select("front_image, back_image").eq("id", cardId).single();
  const { error } = await supabase.from("flashcards").update(parsed.value).eq("id", cardId);
  if (error) return { error: "Non sono riuscito a salvare la carta." };
  const removed = [old?.front_image, old?.back_image].filter(
    (p): p is string => Boolean(p) && p !== parsed.value.front_image && p !== parsed.value.back_image,
  );
  if (removed.length) await supabase.storage.from("allegati").remove(removed);
  refresh(examId);
  return { ok: "Carta aggiornata." };
}

export async function deleteCard(cardId: string, examId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("flashcards").select("front_image, back_image").eq("id", cardId).single();
  const images = [data?.front_image, data?.back_image].filter((p): p is string => Boolean(p));
  if (images.length) await supabase.storage.from("allegati").remove(images);
  await supabase.from("flashcards").delete().eq("id", cardId);
  refresh(examId);
}

/** Riporta la carta allo stato "nuova" */
export async function resetCard(cardId: string, examId: string) {
  const { supabase } = await requireUser();
  await supabase
    .from("flashcards")
    .update({ state: "nuova", due_on: null, interval_days: 0, ease: 2.5, reps: 0, lapses: 0, last_reviewed_at: null })
    .eq("id", cardId);
  refresh(examId);
}

/** Salva più carte insieme (elenco incollato o generate con l'AI) */
export async function saveCards(
  examId: string,
  lesson: string | null,
  source: "importata" | "ai",
  cards: CardInput[],
): Promise<{ error?: string; saved?: number }> {
  const clean = cards
    .map((c) => ({ front: String(c.front ?? "").trim(), back: String(c.back ?? "").trim() }))
    .filter((c) => c.front && c.back && c.front.length <= MAX_LEN && c.back.length <= MAX_LEN);
  if (!clean.length) return { error: "Nessuna carta valida da salvare." };
  if (clean.length > 500) return { error: "Al massimo 500 carte alla volta." };
  const { supabase } = await requireUser();
  const lesson_id = lesson && UUID.test(lesson) ? lesson : null;
  const { error } = await supabase.from("flashcards").insert(clean.map((c) => ({ ...c, exam_id: examId, lesson_id, source })));
  if (error) return { error: "Non sono riuscito a salvare le carte." };
  refresh(examId);
  return { saved: clean.length };
}

export type GenerateState = { error?: string; cards?: CardInput[] } | undefined;

export async function generateCards(examId: string, _: GenerateState, f: FormData): Promise<GenerateState> {
  if (!aiConfigured()) return { error: "La generazione con l'AI non è ancora configurata (manca ANTHROPIC_API_KEY su Vercel)." };
  const notes = String(f.get("notes") ?? "").trim();
  const count = Math.round(Number(f.get("count") ?? 15));
  if (notes.length < 80) return { error: "Incolla appunti un po' più lunghi (almeno qualche riga)." };
  if (notes.length > MAX_NOTES_CHARS) return { error: `Appunti troppo lunghi: al massimo ${MAX_NOTES_CHARS.toLocaleString("it-IT")} caratteri. Dividili in più parti.` };
  if (!Number.isFinite(count) || count < MIN_CARDS || count > MAX_CARDS) return { error: `Scegli tra ${MIN_CARDS} e ${MAX_CARDS} carte.` };

  const { supabase } = await requireUser();
  const { data: exam } = await supabase.from("exams").select("name").eq("id", examId).single();
  if (!exam) return { error: "Esame non trovato." };
  const lesson = lessonId(f.get("lesson_id"));
  const { data: l } = lesson ? await supabase.from("lessons").select("title").eq("id", lesson).single() : { data: null };

  const result = await generateCardsFromNotes({ notes, count, examName: exam.name, lessonTitle: l?.title ?? null });
  return "error" in result ? { error: result.error } : { cards: result.cards };
}

/** Registra una risposta durante il ripasso e restituisce il nuovo stato della carta */
export async function reviewCard(cardId: string, rating: Rating) {
  if (![1, 2, 3, 4].includes(rating)) return { error: "Risposta non valida." };
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);
  const { data: card } = await supabase
    .from("flashcards")
    .select("id, exam_id, state, due_on, interval_days, ease, reps, lapses")
    .eq("id", cardId)
    .single();
  if (!card) return { error: "Carta non trovata." };
  const next = schedule({ ...card, ease: Number(card.ease) }, rating, today);
  const now = new Date().toISOString();
  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    supabase
      .from("flashcards")
      .update({
        state: next.state,
        due_on: next.due_on,
        interval_days: next.interval_days,
        ease: next.ease,
        reps: next.reps,
        lapses: next.lapses,
        last_reviewed_at: now,
      })
      .eq("id", cardId),
    supabase.from("flashcard_reviews").insert({ card_id: cardId, rating, interval_days: next.interval_days, reviewed_at: now }),
  ]);
  if (e1 || e2) return { error: "Non sono riuscito a salvare la risposta." };
  return { next };
}

/** Da chiamare a fine sessione per aggiornare conteggi e statistiche */
export async function finishReview(examId: string | null) {
  refresh(examId ?? undefined);
}

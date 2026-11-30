import type { Metadata } from "next";
import { getProfile, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { todayInZone } from "@/lib/core/dates";
import { renderCardText } from "@/lib/core/card-text";
import { buildQueue } from "@/lib/core/srs";
import { newCardsDoneToday, signedImageUrls, startOfDayIso } from "@/lib/flashcards";
import { ReviewSession, type ReviewCard } from "./review-session";

export const metadata: Metadata = { title: "Ripasso" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReviewPage({ searchParams }: PageProps<"/flashcard/ripasso">) {
  const sp = await searchParams;
  const examId = typeof sp.esame === "string" && UUID.test(sp.esame) ? sp.esame : null;
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  let query = supabase
    .from("flashcards")
    .select("id, exam_id, front, back, front_image, back_image, state, due_on, interval_days, ease, reps, lapses, created_at, exams(name, color)")
    .or(`state.eq.nuova,due_on.lte.${today}`);
  if (examId) query = query.eq("exam_id", examId);
  const [{ data }, newDone] = await Promise.all([query, newCardsDoneToday(startOfDayIso(today, profile.timezone))]);

  const queue = buildQueue(data ?? [], today, profile.flashcards_new_per_day, newDone);
  const urls = await signedImageUrls(queue.flatMap((c) => [c.front_image, c.back_image]));
  const cards: ReviewCard[] = queue.map((c) => ({
    id: c.id,
    examName: c.exams?.name ?? "",
    color: c.exams?.color ?? "yellow",
    frontHtml: c.front === "(immagine)" && c.front_image ? "" : renderCardText(c.front),
    backHtml: c.back === "(immagine)" && c.back_image ? "" : renderCardText(c.back),
    frontImage: c.front_image ? (urls.get(c.front_image) ?? null) : null,
    backImage: c.back_image ? (urls.get(c.back_image) ?? null) : null,
    sched: { state: c.state, due_on: c.due_on, interval_days: c.interval_days, ease: Number(c.ease), reps: c.reps, lapses: c.lapses },
  }));
  const examName = examId ? (data?.[0]?.exams?.name ?? null) : null;

  return (
    <>
      <PageHeader title="Ripasso" backHref={examId ? `/flashcard/${examId}` : "/flashcard"} subtitle={examName ?? "Tutti i mazzi"} />
      <ReviewSession cards={cards} today={today} examId={examId} />
    </>
  );
}

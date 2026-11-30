import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ImageIcon, Play, Search } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipLink } from "@/components/ui/chip";
import { inputClass } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { todayInZone, daysBetween } from "@/lib/core/dates";
import { renderCardText } from "@/lib/core/card-text";
import { deckCounts, intervalLabel } from "@/lib/core/srs";
import { aiConfigured, MAX_CARDS, MAX_NOTES_CHARS, MIN_CARDS } from "@/lib/flashcard-ai";
import { signedImageUrls } from "@/lib/flashcards";
import { CardHtml } from "../card-html";
import { CardActions } from "./card-actions";
import { CardForm } from "./card-form";
import { PasteCards } from "./paste-cards";
import { AiCards } from "./ai-cards";

export const metadata: Metadata = { title: "Mazzo" };

const TABS = { carte: "Carte", aggiungi: "Aggiungi", incolla: "Incolla elenco", ai: "Genera con AI" } as const;
type Tab = keyof typeof TABS;

export default async function DeckPage({ params, searchParams }: PageProps<"/flashcard/[examId]">) {
  const { examId } = await params;
  const sp = await searchParams;
  const profile = await getProfile();
  const { supabase, userId } = await requireUser();
  const today = todayInZone(profile.timezone);

  const { data: exam } = await supabase.from("exams").select("id, name, color").eq("id", examId).maybeSingle();
  if (!exam) notFound();

  const tab: Tab = typeof sp.scheda === "string" && sp.scheda in TABS ? (sp.scheda as Tab) : "carte";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const lessonFilter = typeof sp.lezione === "string" ? sp.lezione : "";
  const editId = typeof sp.modifica === "string" ? sp.modifica : null;

  const [lessonsRes, cardsRes] = await Promise.all([
    supabase.from("lessons").select("id, title").eq("exam_id", examId).order("position"),
    supabase
      .from("flashcards")
      .select("id, front, back, front_image, back_image, lesson_id, state, due_on, interval_days, created_at, source")
      .eq("exam_id", examId)
      .order("created_at"),
  ]);
  const lessons = lessonsRes.data ?? [];
  const allCards = cardsRes.data ?? [];
  const counts = deckCounts(allCards, today);
  const lessonTitle = new Map(lessons.map((l) => [l.id, l.title]));

  const needle = q.toLowerCase();
  const cards = allCards.filter(
    (c) =>
      (!lessonFilter || c.lesson_id === lessonFilter) &&
      (!needle || c.front.toLowerCase().includes(needle) || c.back.toLowerCase().includes(needle)),
  );
  const editing = editId ? allCards.find((c) => c.id === editId) : undefined;
  const editUrls = editing ? await signedImageUrls([editing.front_image, editing.back_image]) : new Map<string, string>();
  const href = (t: Tab) => `/flashcard/${examId}?scheda=${t}`;

  const status = (c: (typeof allCards)[number]) => {
    if (c.state === "nuova") return "nuova";
    if (!c.due_on || c.due_on <= today) return "da ripassare";
    return `tra ${intervalLabel(daysBetween(today, c.due_on))}`;
  };

  return (
    <>
      <PageHeader
        title={exam.name}
        backHref="/flashcard"
        subtitle={`${counts.total} ${counts.total === 1 ? "carta" : "carte"} · ${counts.fresh} ${counts.fresh === 1 ? "nuova" : "nuove"} · ${counts.due} da ripassare`}
        action={
          counts.total > 0 ? (
            <span className="hidden shrink-0 sm:block">
              <ButtonLink href={`/flashcard/ripasso?esame=${examId}`} className="h-10">
                <Play className="size-4 fill-current" /> Ripassa
              </ButtonLink>
            </span>
          ) : null
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <ChipLink key={t} href={href(t)} active={tab === t}>
            {TABS[t]}
          </ChipLink>
        ))}
      </div>

      {tab === "carte" && (
        <div className="space-y-4">
          {counts.total > 0 && (
            <ButtonLink href={`/flashcard/ripasso?esame=${examId}`} className="w-full sm:hidden">
              <Play className="size-4 fill-current" /> Ripassa questo mazzo
            </ButtonLink>
          )}
          {editing && (
            <Card tone="outline" className="border-white">
              <p className="mb-3 font-bold">Modifica carta</p>
              <CardForm
                examId={examId}
                userId={userId}
                lessons={lessons}
                card={{
                  id: editing.id,
                  front: editing.front === "(immagine)" && editing.front_image ? "" : editing.front,
                  back: editing.back === "(immagine)" && editing.back_image ? "" : editing.back,
                  lesson_id: editing.lesson_id,
                  front_image: editing.front_image,
                  back_image: editing.back_image,
                  front_image_url: editing.front_image ? (editUrls.get(editing.front_image) ?? null) : null,
                  back_image_url: editing.back_image ? (editUrls.get(editing.back_image) ?? null) : null,
                }}
              />
            </Card>
          )}
          {allCards.length > 0 && (
            <form className="flex flex-wrap gap-2" role="search">
              <input type="hidden" name="scheda" value="carte" />
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Cerca nelle carte</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input name="q" defaultValue={q} placeholder="Cerca nelle carte" className={cn(inputClass, "h-11 pl-10")} />
              </label>
              {lessons.length > 0 && (
                <select name="lezione" defaultValue={lessonFilter} aria-label="Filtra per lezione" className={cn(inputClass, "h-11 w-auto max-w-56")}>
                  <option value="">Tutte le lezioni</option>
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              )}
              <button type="submit" className="h-11 rounded-full border border-line px-4 text-sm font-bold hover:bg-surface-2">
                Filtra
              </button>
            </form>
          )}
          {cards.length ? (
            <ul className="space-y-2">
              {cards.map((c) => (
                <li key={c.id} className={cn("rounded-3xl border border-line p-4", c.id === editId && "border-white")}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <CardHtml html={renderCardText(c.front)} className="font-semibold" />
                      <CardHtml html={renderCardText(c.back)} className="text-sm text-muted" />
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <span className={cn("font-bold", c.state === "nuova" ? "text-neon-blue" : !c.due_on || c.due_on <= today ? "text-neon-pink" : "")}>
                          {status(c)}
                        </span>
                        {c.lesson_id && lessonTitle.get(c.lesson_id) && <span>· {lessonTitle.get(c.lesson_id)}</span>}
                        {(c.front_image || c.back_image) && (
                          <span className="inline-flex items-center gap-1">
                            · <ImageIcon className="size-3.5" /> immagine
                          </span>
                        )}
                        {c.source === "ai" && <span>· AI</span>}
                      </p>
                    </div>
                    <CardActions examId={examId} cardId={c.id} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Card tone="outline" className="text-sm text-muted">
              {allCards.length ? (
                "Nessuna carta corrisponde alla ricerca."
              ) : (
                <>
                  Ancora nessuna carta. Puoi{" "}
                  <Link href={href("aggiungi")} className="font-bold text-white underline">
                    scriverne una
                  </Link>
                  ,{" "}
                  <Link href={href("incolla")} className="font-bold text-white underline">
                    incollare un elenco
                  </Link>{" "}
                  o{" "}
                  <Link href={href("ai")} className="font-bold text-white underline">
                    generarle dagli appunti
                  </Link>
                  .
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === "aggiungi" && (
        <Card tone="outline" className="max-w-3xl">
          <CardForm examId={examId} userId={userId} lessons={lessons} />
        </Card>
      )}

      {tab === "incolla" && <PasteCards examId={examId} lessons={lessons} />}

      {tab === "ai" && (
        <AiCards
          examId={examId}
          lessons={lessons}
          configured={aiConfigured()}
          limits={{ maxChars: MAX_NOTES_CHARS, minCards: MIN_CARDS, maxCards: MAX_CARDS }}
        />
      )}
    </>
  );
}

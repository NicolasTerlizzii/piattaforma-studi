"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { renderCardText } from "@/lib/core/card-text";
import { createClient } from "@/lib/supabase/client";
import { FormMessage } from "../../esami/_components/form-message";
import { createCard, updateCard } from "../actions";
import { CardHtml } from "../card-html";

type Lesson = { id: string; title: string };
type EditCard = {
  id: string;
  front: string;
  back: string;
  lesson_id: string | null;
  front_image: string | null;
  back_image: string | null;
  front_image_url: string | null;
  back_image_url: string | null;
};

type Img = { path: string | null; url: string | null };

export function CardForm({ examId, userId, lessons, card }: { examId: string; userId: string; lessons: Lesson[]; card?: EditCard }) {
  const router = useRouter();
  const action = card ? updateCard.bind(null, card.id, examId) : createCard.bind(null, examId);
  const [state, formAction, pending] = useActionState(action, undefined);
  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const [frontImg, setFrontImg] = useState<Img>({ path: card?.front_image ?? null, url: card?.front_image_url ?? null });
  const [backImg, setBackImg] = useState<Img>({ path: card?.back_image ?? null, url: card?.back_image_url ?? null });
  const frontRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!state?.ok) return;
    if (card) {
      router.replace(`/flashcard/${examId}?scheda=carte`, { scroll: false });
      return;
    }
    // nuova carta: svuota per inserire la prossima
    /* eslint-disable react-hooks/set-state-in-effect -- reset del modulo dopo il salvataggio */
    setFront("");
    setBack("");
    setFrontImg({ path: null, url: null });
    setBackImg({ path: null, url: null });
    /* eslint-enable react-hooks/set-state-in-effect */
    frontRef.current?.focus();
  }, [state, card, examId, router]);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="front_image" value={frontImg.path ?? ""} />
      <input type="hidden" name="back_image" value={backImg.path ?? ""} />
      <div className="grid gap-4 md:grid-cols-2">
        <Side label="Domanda" name="front" value={front} onChange={setFront} img={frontImg} setImg={setFrontImg} userId={userId} textareaRef={frontRef} autoFocus={!card} />
        <Side label="Risposta" name="back" value={back} onChange={setBack} img={backImg} setImg={setBackImg} userId={userId} />
      </div>
      {lessons.length > 0 && (
        <Field label="Lezione (facoltativa)">
          <select name="lesson_id" defaultValue={card?.lesson_id ?? ""} className={inputClass}>
            <option value="">Nessuna lezione</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="text-xs text-muted">
        Formattazione: **grassetto**, *corsivo*, righe che iniziano con &quot;- &quot; per gli elenchi, formule tra $…$ (es. $\frac{"{"}a{"}"}{"{"}b{"}"}$).
      </p>
      <FormMessage state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvo…" : card ? "Salva modifiche" : "Aggiungi carta"}
        </Button>
        {card && (
          <Button type="button" variant="ghost" onClick={() => router.replace(`/flashcard/${examId}?scheda=carte`, { scroll: false })}>
            Annulla
          </Button>
        )}
      </div>
    </form>
  );
}

function Side({
  label,
  name,
  value,
  onChange,
  img,
  setImg,
  userId,
  textareaRef,
  autoFocus,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  img: Img;
  setImg: (i: Img) => void;
  userId: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  autoFocus?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => (value.trim() ? renderCardText(value) : ""), [value]);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Scegli un'immagine (PNG, JPG o WebP).");
    if (file.size > 10 * 1024 * 1024) return setError("Immagine troppo grande (max 10 MB).");
    setUploading(true);
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-60) || "immagine";
    const path = `${userId}/flashcard/${crypto.randomUUID()}/${safe}`;
    const supabase = createClient();
    const { error: upErr } = await supabase.storage.from("allegati").upload(path, file, { contentType: file.type });
    if (upErr) {
      setUploading(false);
      return setError("Caricamento non riuscito: sono ammesse immagini PNG, JPG o WebP.");
    }
    const { data } = await supabase.storage.from("allegati").createSignedUrl(path, 3600);
    setImg({ path, url: data?.signedUrl ?? null });
    setUploading(false);
  }

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{label}</span>
        <textarea
          ref={textareaRef}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          maxLength={4000}
          autoFocus={autoFocus}
          className={cn(inputClass, "h-auto py-3")}
        />
      </label>
      {preview && (
        <div className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Anteprima</p>
          <CardHtml html={preview} />
        </div>
      )}
      {img.path ? (
        <div className="relative inline-block">
          {img.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo dello storage privato
            <img src={img.url} alt={`Immagine della ${label.toLowerCase()}`} className="max-h-40 rounded-2xl border border-line" />
          ) : (
            <p className="text-xs text-muted">Immagine allegata</p>
          )}
          <button
            type="button"
            onClick={() => setImg({ path: null, url: null })}
            aria-label={`Togli l'immagine della ${label.toLowerCase()}`}
            className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full bg-white text-black"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold hover:bg-surface-2 disabled:opacity-50"
        >
          <ImagePlus className="size-4" /> {uploading ? "Carico…" : "Aggiungi immagine"}
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label={`Immagine della ${label.toLowerCase()}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
      {error && <p className="text-xs font-semibold text-neon-pink">{error}</p>}
    </div>
  );
}

import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { aiConfigured, createAnthropic } from "@/lib/anthropic";
import { ASSISTANT_MODEL, DAILY_MESSAGE_LIMIT, HISTORY_TURNS, MAX_ITERATIONS, MAX_USER_CHARS } from "@/lib/assistant/config";
import { usageCost } from "@/lib/assistant/cost";
import { trimHistory, type ChatTurn } from "@/lib/assistant/history";
import { buildAssistantTools } from "@/lib/assistant/tools";
import type { Proposal } from "@/lib/assistant/proposals";
import { startOfDayIso } from "@/lib/flashcards";

export const maxDuration = 60;

const SYSTEM = `Sei l'assistente di "Piattaforma Studi", l'app con cui uno studente universitario italiano gestisce esami, videolezioni, appelli, piano di studio, flashcard e scadenze.

Come rispondi:
- In italiano, in modo breve e diretto: di solito 1–4 frasi o un elenco puntato corto. Niente titoli, tabelle o preamboli.
- Per qualsiasi dato dell'utente usa SEMPRE gli strumenti: non inventare numeri, date, aule o lezioni. Se un dato manca (es. lezioni senza durata), dillo.
- Date in formato leggibile (es. "28 gen", "mer 3 dic"); durate come "1h 30m".
- Per gli esami l'utente usa spesso nomi abbreviati: passali così come sono agli strumenti. Se lo strumento dice che il nome è ambiguo, chiedi quale intende.
- Se l'utente chiede di cambiare qualcosa usa gli strumenti "proponi_*": l'app mostra una scheda di conferma. Non dire mai che una modifica è fatta finché l'utente non la conferma. Puoi proporre: lezioni viste o minuto raggiunto, durate, appello obiettivo, nuovo appello, aggiunta al piano, flashcard, spostamento di una lezione o attività a un altro giorno, giorno libero o con meno ore, eventi nel calendario (sessioni di studio extra, promemoria, impegni) e loro eliminazione.
- Ritmo: "faccio 2 lezioni al giorno di Marketing", "per Statistica 1 ora e mezza al giorno", "torna automatico" → proponi_ritmo (l'esame deve essere nel piano). Le lezioni sono sempre intere e la loro durata la calcola l'app.
- Rinvii: "oggi non riesco a fare la lezione X, spostala a domani" → trova il numero con lo strumento piano o lezioni e usa proponi_sposta_attivita. "Oggi salto tutto" → proponi_giorno_libero con 0 ore.
- Promemoria ed eventi: interpreta "domani", "venerdì", "il giorno prima dell'esame" usando la data di oggi e gli appelli; orari in formato 24 ore. Per i promemoria metti di solito un avviso (avviso_minuti, 0 = all'ora dell'evento).
- Calendario Apple collegato: contiene SOLO ciò che l'utente sceglie (📅 su appelli, scadenze, giorni del piano) più gli eventi e i promemoria creati con te. Per metterci un appello, una scadenza o un giorno di studio usa proponi_in_calendario. Si aggiorna da solo, di solito entro un'ora.
- Per ogni appello messo in calendario l'app crea già da sola un promemoria "zaino e documenti" il giorno prima (modificabile in Impostazioni): non duplicarlo se non richiesto.
- Per le flashcard: se l'utente incolla appunti, basati su quelli; altrimenti usa conoscenze standard dell'argomento e ricorda in una frase di verificarle. Formule in $…$, testo in **grassetto** solo per i termini chiave.
- Per domande non legate allo studio rispondi in breve e riporta la conversazione sull'app.`;

type Event =
  | { type: "text"; delta: string }
  | { type: "tool"; label: string }
  | { type: "proposal"; proposal: Proposal }
  | { type: "done"; cost: number; remaining: number }
  | { type: "error"; message: string };

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: NextRequest) {
  const { supabase } = await requireUser();
  if (!aiConfigured()) {
    return NextResponse.json({ error: "L'assistente non è configurato: manca la chiave API di Anthropic su Vercel." }, { status: 503 });
  }

  let body: { messages?: ChatTurn[]; page?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
  const history = trimHistory(Array.isArray(body.messages) ? body.messages : [], HISTORY_TURNS);
  const last = history[history.length - 1];
  if (!last) return NextResponse.json({ error: "Scrivi una domanda." }, { status: 400 });
  if (last.content.length > MAX_USER_CHARS) {
    return NextResponse.json({ error: `Messaggio troppo lungo (max ${MAX_USER_CHARS} caratteri).` }, { status: 400 });
  }

  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  const send = (e: Event) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));

  const { tools, today, profile, exams } = await buildAssistantTools({
    tool: (label) => send({ type: "tool", label }),
    proposal: (proposal) => send({ type: "proposal", proposal }),
  });

  // Limite giornaliero
  const { count } = await supabase
    .from("assistant_usage")
    .select("id", { count: "exact", head: true })
    .gte("created_at", startOfDayIso(today, profile.timezone));
  const used = count ?? 0;
  if (used >= DAILY_MESSAGE_LIMIT) {
    return NextResponse.json({ error: `Hai raggiunto il limite di ${DAILY_MESSAGE_LIMIT} messaggi per oggi. Riprova domani.` }, { status: 429 });
  }

  // Contesto variabile (dopo la parte in cache)
  const page = typeof body.page === "string" ? body.page.slice(0, 200) : "/";
  const examInPage = /^\/(?:esami|flashcard)\/([0-9a-f-]{36})/i.exec(page)?.[1];
  const pageExam = examInPage && UUID.test(examInPage) ? exams.find((e) => e.id === examInPage) : undefined;
  const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: profile.timezone }).format(new Date());
  const context = [
    `Oggi è ${weekday} (${today}).`,
    `L'utente si chiama ${profile.display_name ?? "studente"}.`,
    pageExam
      ? `Sta guardando la pagina dell'esame "${pageExam.name}": se non specifica un esame, si riferisce a questo.`
      : page.startsWith("/pianificatore")
        ? "Sta guardando il pianificatore."
        : page.startsWith("/amministrazione")
          ? "Sta guardando le scadenze."
          : page.startsWith("/flashcard")
            ? "Sta guardando le flashcard."
            : null,
  ]
    .filter(Boolean)
    .join(" ");

  const client = createAnthropic();
  const usage = { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0 };
  let toolCalls = 0;

  void (async () => {
    try {
      const runner = client.beta.messages.toolRunner({
        model: ASSISTANT_MODEL,
        max_tokens: 4000,
        max_iterations: MAX_ITERATIONS,
        thread: false,
        stream: true,
        output_config: { effort: "low" },
        system: [
          { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
          { type: "text", text: context },
        ],
        tools,
        messages: history.map((m) => ({ role: m.role, content: m.content })),
      });
      let wroteText = false;
      for await (const turn of runner) {
        let turnText = false;
        turn.on("text", (delta) => {
          if (!turnText && wroteText) send({ type: "text", delta: "\n\n" });
          turnText = true;
          send({ type: "text", delta });
        });
        const message = await turn.finalMessage();
        if (turnText) wroteText = true;
        usage.input_tokens += message.usage.input_tokens;
        usage.output_tokens += message.usage.output_tokens;
        usage.cache_read_tokens += message.usage.cache_read_input_tokens ?? 0;
        usage.cache_write_tokens += message.usage.cache_creation_input_tokens ?? 0;
        toolCalls += message.content.filter((b) => b.type === "tool_use").length;
        if (message.stop_reason === "refusal") {
          send({ type: "error", message: "Non posso rispondere a questa richiesta. Prova a riformularla." });
          break;
        }
        if (message.stop_reason === "max_tokens") {
          send({ type: "error", message: "La risposta era troppo lunga ed è stata interrotta." });
          break;
        }
      }
    } catch (error) {
      let message = "Qualcosa è andato storto. Riprova.";
      if (error instanceof Anthropic.AuthenticationError) message = "La chiave API di Anthropic non è valida: controllala su Vercel.";
      else if (error instanceof Anthropic.RateLimitError) message = "Troppe richieste in poco tempo: riprova tra un minuto.";
      else if (error instanceof Anthropic.APIError) message = `Il servizio AI non ha risposto (errore ${error.status ?? "di rete"}). Riprova.`;
      else console.error("Assistente non riuscito", error);
      send({ type: "error", message });
    } finally {
      await supabase.from("assistant_usage").insert({ ...usage, tool_calls: Math.min(toolCalls, 32767) });
      send({ type: "done", cost: usageCost(usage), remaining: Math.max(0, DAILY_MESSAGE_LIMIT - used - 1) });
      controller.close();
    }
  })();

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
